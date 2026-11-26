import { randomUUID } from 'node:crypto';
import { and, desc, eq, ne } from 'drizzle-orm';
import {
  DEFAULT_MAIN_THEME_STYLE,
  DEFAULT_STAGE_THEME_STYLE,
  type PresentationTheme,
  type ThemeOutputStyle,
} from '../../../../../packages/contracts/src/index.js';
import type { CueliaDatabase } from '../../db/client.js';
import { theme } from '../../db/schema.js';
import type { ValidatedThemeData } from './theme-validator.js';

export interface ThemeRepository {
  listByWorkspace(workspaceId: string): Promise<PresentationTheme[]>;
  findById(id: string): Promise<PresentationTheme | null>;
  findDefaultByWorkspace(workspaceId: string): Promise<PresentationTheme | null>;
  create(input: {
    workspaceId: string;
    createdByUserId: string | null;
    data: ValidatedThemeData;
  }): Promise<PresentationTheme>;
  update(input: {
    id: string;
    expectedVersion: number;
    data: ValidatedThemeData;
  }): Promise<{ ok: true; theme: PresentationTheme } | { ok: false; reason: 'NOT_FOUND' | 'VERSION_CONFLICT' }>;
  setDefault(workspaceId: string, themeId: string): Promise<PresentationTheme | null>;
  delete(id: string): Promise<boolean>;
}

function hydrateStyle(style: ThemeOutputStyle, workspaceId: string, fallback: ThemeOutputStyle): ThemeOutputStyle {
  const merged: ThemeOutputStyle = { ...fallback, ...style };
  if (
    (merged.backgroundType === 'image' || merged.backgroundType === 'video') &&
    merged.backgroundImageId
  ) {
    merged.backgroundImageUrl = `/api/v1/media/${encodeURIComponent(merged.backgroundImageId)}/file?workspaceId=${encodeURIComponent(workspaceId)}`;
  } else {
    merged.backgroundImageUrl = null;
  }
  return merged;
}

function mapRow(row: typeof theme.$inferSelect): PresentationTheme {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    isDefault: row.isDefault,
    mainStyle: hydrateStyle(row.mainStyle, row.workspaceId, DEFAULT_MAIN_THEME_STYLE),
    stageStyle: hydrateStyle(row.stageStyle, row.workspaceId, DEFAULT_STAGE_THEME_STYLE),
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

class MemoryThemeRepository implements ThemeRepository {
  private readonly themes = new Map<string, PresentationTheme>();

  async listByWorkspace(workspaceId: string): Promise<PresentationTheme[]> {
    return [...this.themes.values()]
      .filter((t) => t.workspaceId === workspaceId)
      .sort((a, b) => {
        if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      })
      .map((t) => ({
        ...t,
        mainStyle: hydrateStyle(t.mainStyle, t.workspaceId, DEFAULT_MAIN_THEME_STYLE),
        stageStyle: hydrateStyle(t.stageStyle, t.workspaceId, DEFAULT_STAGE_THEME_STYLE),
      }));
  }

  async findById(id: string): Promise<PresentationTheme | null> {
    const found = this.themes.get(id);
    if (!found) return null;
    return {
      ...found,
      mainStyle: hydrateStyle(found.mainStyle, found.workspaceId, DEFAULT_MAIN_THEME_STYLE),
      stageStyle: hydrateStyle(found.stageStyle, found.workspaceId, DEFAULT_STAGE_THEME_STYLE),
    };
  }

  async findDefaultByWorkspace(workspaceId: string): Promise<PresentationTheme | null> {
    for (const item of this.themes.values()) {
      if (item.workspaceId === workspaceId && item.isDefault) {
        return this.findById(item.id);
      }
    }
    return null;
  }

  async create(input: {
    workspaceId: string;
    createdByUserId: string | null;
    data: ValidatedThemeData;
  }): Promise<PresentationTheme> {
    const existingForWs = [...this.themes.values()].filter((t) => t.workspaceId === input.workspaceId);
    const shouldBeDefault = input.data.isDefault || existingForWs.length === 0;
    if (shouldBeDefault) {
      for (const item of existingForWs) {
        item.isDefault = false;
      }
    }

    const now = new Date().toISOString();
    const created: PresentationTheme = {
      id: `thm_${randomUUID().slice(0, 12)}`,
      workspaceId: input.workspaceId,
      name: input.data.name,
      isDefault: shouldBeDefault,
      mainStyle: hydrateStyle(input.data.mainStyle, input.workspaceId, DEFAULT_MAIN_THEME_STYLE),
      stageStyle: hydrateStyle(input.data.stageStyle, input.workspaceId, DEFAULT_STAGE_THEME_STYLE),
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.themes.set(created.id, created);
    return (await this.findById(created.id))!;
  }

  async update(input: {
    id: string;
    expectedVersion: number;
    data: ValidatedThemeData;
  }): Promise<
    { ok: true; theme: PresentationTheme } | { ok: false; reason: 'NOT_FOUND' | 'VERSION_CONFLICT' }
  > {
    const existing = this.themes.get(input.id);
    if (!existing) return { ok: false, reason: 'NOT_FOUND' };
    if (existing.version !== input.expectedVersion) {
      return { ok: false, reason: 'VERSION_CONFLICT' };
    }

    if (input.data.isDefault) {
      for (const item of this.themes.values()) {
        if (item.workspaceId === existing.workspaceId && item.id !== existing.id) {
          item.isDefault = false;
        }
      }
    }

    const updated: PresentationTheme = {
      ...existing,
      name: input.data.name,
      isDefault: input.data.isDefault ? true : existing.isDefault,
      mainStyle: hydrateStyle(input.data.mainStyle, existing.workspaceId, DEFAULT_MAIN_THEME_STYLE),
      stageStyle: hydrateStyle(
        input.data.stageStyle,
        existing.workspaceId,
        DEFAULT_STAGE_THEME_STYLE,
      ),
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };
    this.themes.set(updated.id, updated);
    return { ok: true, theme: (await this.findById(updated.id))! };
  }

  async setDefault(workspaceId: string, themeId: string): Promise<PresentationTheme | null> {
    const target = this.themes.get(themeId);
    if (!target || target.workspaceId !== workspaceId) return null;
    for (const item of this.themes.values()) {
      if (item.workspaceId === workspaceId) {
        item.isDefault = item.id === themeId;
      }
    }
    target.updatedAt = new Date().toISOString();
    return this.findById(themeId);
  }

  async delete(id: string): Promise<boolean> {
    return this.themes.delete(id);
  }
}

class DrizzleThemeRepository implements ThemeRepository {
  constructor(private readonly db: CueliaDatabase) {}

  async listByWorkspace(workspaceId: string): Promise<PresentationTheme[]> {
    const rows = await this.db
      .select()
      .from(theme)
      .where(eq(theme.workspaceId, workspaceId))
      .orderBy(desc(theme.isDefault), desc(theme.updatedAt));
    return rows.map(mapRow);
  }

  async findById(id: string): Promise<PresentationTheme | null> {
    const [row] = await this.db.select().from(theme).where(eq(theme.id, id)).limit(1);
    return row ? mapRow(row) : null;
  }

  async findDefaultByWorkspace(workspaceId: string): Promise<PresentationTheme | null> {
    const [row] = await this.db
      .select()
      .from(theme)
      .where(and(eq(theme.workspaceId, workspaceId), eq(theme.isDefault, true)))
      .limit(1);
    return row ? mapRow(row) : null;
  }

  async create(input: {
    workspaceId: string;
    createdByUserId: string | null;
    data: ValidatedThemeData;
  }): Promise<PresentationTheme> {
    const existing = await this.db
      .select({ id: theme.id })
      .from(theme)
      .where(eq(theme.workspaceId, input.workspaceId))
      .limit(1);
    const shouldBeDefault = input.data.isDefault || existing.length === 0;

    if (shouldBeDefault) {
      await this.db
        .update(theme)
        .set({ isDefault: false })
        .where(eq(theme.workspaceId, input.workspaceId));
    }

    const id = `thm_${randomUUID().slice(0, 12)}`;
    const now = new Date();
    const [inserted] = await this.db
      .insert(theme)
      .values({
        id,
        workspaceId: input.workspaceId,
        name: input.data.name,
        isDefault: shouldBeDefault,
        mainStyle: input.data.mainStyle,
        stageStyle: input.data.stageStyle,
        version: 1,
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return mapRow(inserted!);
  }

  async update(input: {
    id: string;
    expectedVersion: number;
    data: ValidatedThemeData;
  }): Promise<
    { ok: true; theme: PresentationTheme } | { ok: false; reason: 'NOT_FOUND' | 'VERSION_CONFLICT' }
  > {
    const [existing] = await this.db.select().from(theme).where(eq(theme.id, input.id)).limit(1);
    if (!existing) return { ok: false, reason: 'NOT_FOUND' };

    if (input.data.isDefault) {
      await this.db
        .update(theme)
        .set({ isDefault: false })
        .where(and(eq(theme.workspaceId, existing.workspaceId), ne(theme.id, existing.id)));
    }

    const [updated] = await this.db
      .update(theme)
      .set({
        name: input.data.name,
        isDefault: input.data.isDefault ? true : existing.isDefault,
        mainStyle: input.data.mainStyle,
        stageStyle: input.data.stageStyle,
        version: existing.version + 1,
        updatedAt: new Date(),
      })
      .where(and(eq(theme.id, input.id), eq(theme.version, input.expectedVersion)))
      .returning();

    if (!updated) {
      return { ok: false, reason: 'VERSION_CONFLICT' };
    }
    return { ok: true, theme: mapRow(updated) };
  }

  async setDefault(workspaceId: string, themeId: string): Promise<PresentationTheme | null> {
    const [existing] = await this.db
      .select()
      .from(theme)
      .where(and(eq(theme.id, themeId), eq(theme.workspaceId, workspaceId)))
      .limit(1);
    if (!existing) return null;

    await this.db
      .update(theme)
      .set({ isDefault: false })
      .where(eq(theme.workspaceId, workspaceId));

    const [updated] = await this.db
      .update(theme)
      .set({ isDefault: true, updatedAt: new Date() })
      .where(eq(theme.id, themeId))
      .returning();

    return updated ? mapRow(updated) : null;
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await this.db.delete(theme).where(eq(theme.id, id)).returning({ id: theme.id });
    return deleted.length > 0;
  }
}

export function createThemeRepository(db?: CueliaDatabase): ThemeRepository {
  return db ? new DrizzleThemeRepository(db) : new MemoryThemeRepository();
}
