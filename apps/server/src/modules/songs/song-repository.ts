import { randomUUID } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import {
  DEFAULT_SLIDE_LAYOUT,
  type SlideLayoutConfig,
  type Song,
  type SongSection,
} from '../../../../../packages/contracts/src/index.js';
import type { CueliaDatabase } from '../../db/client.js';
import { song } from '../../db/schema.js';
import {
  buildSongSearchText,
  normalizeSearchText,
  type ValidatedSongData,
} from './song-parser.js';

export interface ListSongsFilter {
  workspaceId: string;
  query?: string;
  tag?: string;
  language?: string;
  includeArchived?: boolean;
}

export type UpdateSongResult =
  | { ok: true; song: Song }
  | { ok: false; code: 'NOT_FOUND' | 'VERSION_CONFLICT' };

export interface SongRepository {
  listSongs(filter: ListSongsFilter): Promise<Song[]>;
  listDistinctTags(workspaceId: string): Promise<string[]>;
  findById(id: string): Promise<Song | null>;
  createSong(input: {
    workspaceId: string;
    createdByUserId: string;
    data: ValidatedSongData;
  }): Promise<Song>;
  updateSong(input: {
    id: string;
    data: ValidatedSongData;
    expectedVersion?: number;
  }): Promise<UpdateSongResult>;
  duplicateSong(input: {
    id: string;
    createdByUserId: string;
    copySuffix: string;
  }): Promise<Song | null>;
  setArchived(id: string, archived: boolean): Promise<Song | null>;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function normalizeSongRow(row: {
  id: string;
  workspaceId: string;
  title: string;
  author: string;
  language: string;
  musicalKey: string;
  copyright: string;
  ccliNumber: string;
  notes: string;
  tags: string[];
  sections: SongSection[];
  defaultOrder: string[];
  themeId?: string | null;
  backgroundVideoId?: string | null;
  backgroundVideoUrl?: string | null;
  layout?: SlideLayoutConfig | null;
  archived: boolean;
  version: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}): Song {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    author: row.author,
    language: row.language,
    musicalKey: row.musicalKey,
    copyright: row.copyright,
    ccliNumber: row.ccliNumber,
    notes: row.notes,
    tags: Array.isArray(row.tags) ? [...row.tags] : [],
    sections: Array.isArray(row.sections) ? row.sections.map((s) => ({ ...s })) : [],
    defaultOrder: Array.isArray(row.defaultOrder) ? [...row.defaultOrder] : [],
    themeId: row.themeId ?? null,
    backgroundVideoId: row.backgroundVideoId ?? null,
    backgroundVideoUrl: row.backgroundVideoUrl ?? null,
    layout: row.layout ? { ...DEFAULT_SLIDE_LAYOUT, ...row.layout } : { ...DEFAULT_SLIDE_LAYOUT },
    archived: Boolean(row.archived),
    version: Number(row.version ?? 1),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function matchesFilter(
  entry: {
    searchText: string;
    tags: string[];
    language: string;
    archived: boolean;
  },
  filter: ListSongsFilter,
): boolean {
  if (!filter.includeArchived && entry.archived) return false;
  if (filter.language && entry.language.toLowerCase() !== filter.language.toLowerCase()) {
    return false;
  }
  if (filter.tag) {
    const wanted = filter.tag.toLowerCase();
    if (!entry.tags.some((t) => t.toLowerCase() === wanted)) return false;
  }
  if (filter.query) {
    const terms = normalizeSearchText(filter.query).split(' ').filter(Boolean);
    for (const term of terms) {
      if (!entry.searchText.includes(term)) return false;
    }
  }
  return true;
}

export class DrizzleSongRepository implements SongRepository {
  constructor(private readonly db: CueliaDatabase) {}

  async listSongs(filter: ListSongsFilter): Promise<Song[]> {
    const conditions = [eq(song.workspaceId, filter.workspaceId)];
    if (!filter.includeArchived) {
      conditions.push(eq(song.archived, false));
    }
    const rows = await this.db
      .select()
      .from(song)
      .where(and(...conditions))
      .orderBy(asc(song.title));

    return rows
      .filter((row) =>
        matchesFilter(
          {
            searchText: row.searchText,
            tags: row.tags,
            language: row.language,
            archived: row.archived,
          },
          filter,
        ),
      )
      .map(normalizeSongRow);
  }

  async listDistinctTags(workspaceId: string): Promise<string[]> {
    const rows = await this.db
      .select({ tags: song.tags })
      .from(song)
      .where(eq(song.workspaceId, workspaceId));
    const unique = new Map<string, string>();
    for (const row of rows) {
      for (const tag of row.tags) {
        const key = tag.toLowerCase();
        if (!unique.has(key)) unique.set(key, tag);
      }
    }
    return [...unique.values()].sort((a, b) => a.localeCompare(b));
  }

  async findById(id: string): Promise<Song | null> {
    const rows = await this.db.select().from(song).where(eq(song.id, id)).limit(1);
    return rows[0] ? normalizeSongRow(rows[0]) : null;
  }

  async createSong(input: {
    workspaceId: string;
    createdByUserId: string;
    data: ValidatedSongData;
  }): Promise<Song> {
    const now = new Date();
    const id = `song_${randomUUID().replace(/-/g, '')}`;
    const rows = await this.db
      .insert(song)
      .values({
        id,
        workspaceId: input.workspaceId,
        title: input.data.title,
        author: input.data.author,
        language: input.data.language,
        musicalKey: input.data.musicalKey,
        copyright: input.data.copyright,
        ccliNumber: input.data.ccliNumber,
        notes: input.data.notes,
        tags: input.data.tags,
        sections: input.data.sections,
        defaultOrder: input.data.defaultOrder,
        themeId: input.data.themeId,
        backgroundVideoId: input.data.backgroundVideoId,
        backgroundVideoUrl: input.data.backgroundVideoUrl,
        layout: input.data.layout,
        searchText: input.data.searchText,
        archived: false,
        version: 1,
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return normalizeSongRow(rows[0]!);
  }

  async updateSong(input: {
    id: string;
    data: ValidatedSongData;
    expectedVersion?: number;
  }): Promise<UpdateSongResult> {
    const existing = await this.findById(input.id);
    if (!existing) return { ok: false, code: 'NOT_FOUND' };

    if (input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      return { ok: false, code: 'VERSION_CONFLICT' };
    }

    const whereClause =
      input.expectedVersion !== undefined
        ? and(eq(song.id, input.id), eq(song.version, input.expectedVersion))
        : eq(song.id, input.id);

    const rows = await this.db
      .update(song)
      .set({
        title: input.data.title,
        author: input.data.author,
        language: input.data.language,
        musicalKey: input.data.musicalKey,
        copyright: input.data.copyright,
        ccliNumber: input.data.ccliNumber,
        notes: input.data.notes,
        tags: input.data.tags,
        sections: input.data.sections,
        defaultOrder: input.data.defaultOrder,
        themeId: input.data.themeId,
        backgroundVideoId: input.data.backgroundVideoId,
        backgroundVideoUrl: input.data.backgroundVideoUrl,
        layout: input.data.layout,
        searchText: input.data.searchText,
        version: existing.version + 1,
        updatedAt: new Date(),
      })
      .where(whereClause)
      .returning();

    if (!rows[0]) {
      return { ok: false, code: 'VERSION_CONFLICT' };
    }
    return { ok: true, song: normalizeSongRow(rows[0]) };
  }

  async duplicateSong(input: {
    id: string;
    createdByUserId: string;
    copySuffix: string;
  }): Promise<Song | null> {
    const original = await this.findById(input.id);
    if (!original) return null;
    const title = `${original.title} (${input.copySuffix})`.slice(0, 160);
    return this.createSong({
      workspaceId: original.workspaceId,
      createdByUserId: input.createdByUserId,
      data: {
        title,
        author: original.author,
        language: original.language,
        musicalKey: original.musicalKey,
        copyright: original.copyright,
        ccliNumber: original.ccliNumber,
        notes: original.notes,
        tags: [...original.tags],
        sections: original.sections.map((s) => ({ ...s })),
        defaultOrder: [...original.defaultOrder],
        themeId: original.themeId ?? null,
        backgroundVideoId: original.backgroundVideoId ?? null,
        backgroundVideoUrl: original.backgroundVideoUrl ?? null,
        layout: original.layout ? { ...DEFAULT_SLIDE_LAYOUT, ...original.layout } : { ...DEFAULT_SLIDE_LAYOUT },
        searchText: buildSongSearchText({
          title,
          author: original.author,
          tags: original.tags,
          sections: original.sections,
        }),
      },
    });
  }

  async setArchived(id: string, archived: boolean): Promise<Song | null> {
    const existing = await this.findById(id);
    if (!existing) return null;
    const rows = await this.db
      .update(song)
      .set({
        archived,
        version: existing.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(song.id, id))
      .returning();
    return rows[0] ? normalizeSongRow(rows[0]) : null;
  }
}

interface MemorySongRecord {
  id: string;
  workspaceId: string;
  title: string;
  author: string;
  language: string;
  musicalKey: string;
  copyright: string;
  ccliNumber: string;
  notes: string;
  tags: string[];
  sections: SongSection[];
  defaultOrder: string[];
  themeId: string | null;
  backgroundVideoId: string | null;
  backgroundVideoUrl: string | null;
  layout: SlideLayoutConfig;
  searchText: string;
  archived: boolean;
  version: number;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

export class MemorySongRepository implements SongRepository {
  private readonly records: MemorySongRecord[] = [];

  async listSongs(filter: ListSongsFilter): Promise<Song[]> {
    return this.records
      .filter((r) => r.workspaceId === filter.workspaceId && matchesFilter(r, filter))
      .sort((a, b) => a.title.localeCompare(b.title))
      .map(normalizeSongRow);
  }

  async listDistinctTags(workspaceId: string): Promise<string[]> {
    const unique = new Map<string, string>();
    for (const record of this.records) {
      if (record.workspaceId !== workspaceId) continue;
      for (const tag of record.tags) {
        const key = tag.toLowerCase();
        if (!unique.has(key)) unique.set(key, tag);
      }
    }
    return [...unique.values()].sort((a, b) => a.localeCompare(b));
  }

  async findById(id: string): Promise<Song | null> {
    const found = this.records.find((r) => r.id === id);
    return found ? normalizeSongRow(found) : null;
  }

  async createSong(input: {
    workspaceId: string;
    createdByUserId: string;
    data: ValidatedSongData;
  }): Promise<Song> {
    const now = new Date();
    const record: MemorySongRecord = {
      id: `song_${randomUUID().replace(/-/g, '')}`,
      workspaceId: input.workspaceId,
      title: input.data.title,
      author: input.data.author,
      language: input.data.language,
      musicalKey: input.data.musicalKey,
      copyright: input.data.copyright,
      ccliNumber: input.data.ccliNumber,
      notes: input.data.notes,
      tags: [...input.data.tags],
      sections: input.data.sections.map((s) => ({ ...s })),
      defaultOrder: [...input.data.defaultOrder],
      themeId: input.data.themeId,
      backgroundVideoId: input.data.backgroundVideoId,
      backgroundVideoUrl: input.data.backgroundVideoUrl,
      layout: { ...input.data.layout },
      searchText: input.data.searchText,
      archived: false,
      version: 1,
      createdByUserId: input.createdByUserId,
      createdAt: now,
      updatedAt: now,
    };
    this.records.push(record);
    return normalizeSongRow(record);
  }

  async updateSong(input: {
    id: string;
    data: ValidatedSongData;
    expectedVersion?: number;
  }): Promise<UpdateSongResult> {
    const record = this.records.find((r) => r.id === input.id);
    if (!record) return { ok: false, code: 'NOT_FOUND' };
    if (input.expectedVersion !== undefined && record.version !== input.expectedVersion) {
      return { ok: false, code: 'VERSION_CONFLICT' };
    }
    record.title = input.data.title;
    record.author = input.data.author;
    record.language = input.data.language;
    record.musicalKey = input.data.musicalKey;
    record.copyright = input.data.copyright;
    record.ccliNumber = input.data.ccliNumber;
    record.notes = input.data.notes;
    record.tags = [...input.data.tags];
    record.sections = input.data.sections.map((s) => ({ ...s }));
    record.defaultOrder = [...input.data.defaultOrder];
    record.themeId = input.data.themeId;
    record.backgroundVideoId = input.data.backgroundVideoId;
    record.backgroundVideoUrl = input.data.backgroundVideoUrl;
    record.layout = { ...input.data.layout };
    record.searchText = input.data.searchText;
    record.version += 1;
    record.updatedAt = new Date();
    return { ok: true, song: normalizeSongRow(record) };
  }

  async duplicateSong(input: {
    id: string;
    createdByUserId: string;
    copySuffix: string;
  }): Promise<Song | null> {
    const original = await this.findById(input.id);
    if (!original) return null;
    const title = `${original.title} (${input.copySuffix})`.slice(0, 160);
    return this.createSong({
      workspaceId: original.workspaceId,
      createdByUserId: input.createdByUserId,
      data: {
        title,
        author: original.author,
        language: original.language,
        musicalKey: original.musicalKey,
        copyright: original.copyright,
        ccliNumber: original.ccliNumber,
        notes: original.notes,
        tags: [...original.tags],
        sections: original.sections.map((s) => ({ ...s })),
        defaultOrder: [...original.defaultOrder],
        themeId: original.themeId ?? null,
        backgroundVideoId: original.backgroundVideoId ?? null,
        backgroundVideoUrl: original.backgroundVideoUrl ?? null,
        layout: original.layout ? { ...DEFAULT_SLIDE_LAYOUT, ...original.layout } : { ...DEFAULT_SLIDE_LAYOUT },
        searchText: buildSongSearchText({
          title,
          author: original.author,
          tags: original.tags,
          sections: original.sections,
        }),
      },
    });
  }

  async setArchived(id: string, archived: boolean): Promise<Song | null> {
    const record = this.records.find((r) => r.id === id);
    if (!record) return null;
    record.archived = archived;
    record.version += 1;
    record.updatedAt = new Date();
    return normalizeSongRow(record);
  }
}

export function createSongRepository(db?: CueliaDatabase): SongRepository {
  return db ? new DrizzleSongRepository(db) : new MemorySongRepository();
}
