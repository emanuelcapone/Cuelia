import { randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import type { ImageFitMode, MediaAsset } from '../../../../../packages/contracts/src/index.js';
import type { CueliaDatabase } from '../../db/client.js';
import { mediaAsset } from '../../db/schema.js';

export interface StoredMediaRecord extends MediaAsset {
  storageKey: string;
}

export interface MediaRepository {
  listByWorkspace(workspaceId: string, query?: string): Promise<MediaAsset[]>;
  findById(id: string): Promise<StoredMediaRecord | null>;
  create(input: {
    workspaceId: string;
    createdByUserId: string | null;
    title: string;
    fileName: string;
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
    width: number;
    height: number;
    fitMode: ImageFitMode;
    tags: string[];
  }): Promise<StoredMediaRecord>;
  update(input: {
    id: string;
    title?: string;
    fitMode?: ImageFitMode;
    tags?: string[];
  }): Promise<StoredMediaRecord | null>;
  delete(id: string): Promise<StoredMediaRecord | null>;
}

function buildFileUrl(id: string, workspaceId: string): string {
  return `/api/v1/media/${encodeURIComponent(id)}/file?workspaceId=${encodeURIComponent(workspaceId)}`;
}

function stripStorageKey(record: StoredMediaRecord): MediaAsset {
  return {
    id: record.id,
    workspaceId: record.workspaceId,
    title: record.title,
    fileName: record.fileName,
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
    width: record.width,
    height: record.height,
    fitMode: record.fitMode,
    tags: record.tags,
    url: record.url,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function mapRow(row: typeof mediaAsset.$inferSelect): StoredMediaRecord {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    fileName: row.fileName,
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    fitMode: row.fitMode,
    tags: Array.isArray(row.tags) ? row.tags : [],
    url: buildFileUrl(row.id, row.workspaceId),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function matchesQuery(asset: MediaAsset, query?: string): boolean {
  const q = query?.trim().toLowerCase();
  if (!q) return true;
  return (
    asset.title.toLowerCase().includes(q) ||
    asset.fileName.toLowerCase().includes(q) ||
    asset.tags.some((t) => t.toLowerCase().includes(q))
  );
}

class MemoryMediaRepository implements MediaRepository {
  private readonly records = new Map<string, StoredMediaRecord>();

  async listByWorkspace(workspaceId: string, query?: string): Promise<MediaAsset[]> {
    return [...this.records.values()]
      .filter((r) => r.workspaceId === workspaceId && matchesQuery(r, query))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(stripStorageKey);
  }

  async findById(id: string): Promise<StoredMediaRecord | null> {
    return this.records.get(id) ?? null;
  }

  async create(input: {
    workspaceId: string;
    createdByUserId: string | null;
    title: string;
    fileName: string;
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
    width: number;
    height: number;
    fitMode: ImageFitMode;
    tags: string[];
  }): Promise<StoredMediaRecord> {
    const id = `med_${randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    const record: StoredMediaRecord = {
      id,
      workspaceId: input.workspaceId,
      title: input.title,
      fileName: input.fileName,
      storageKey: input.storageKey,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      width: input.width,
      height: input.height,
      fitMode: input.fitMode,
      tags: [...input.tags],
      url: buildFileUrl(id, input.workspaceId),
      createdAt: now,
      updatedAt: now,
    };
    this.records.set(id, record);
    return record;
  }

  async update(input: {
    id: string;
    title?: string;
    fitMode?: ImageFitMode;
    tags?: string[];
  }): Promise<StoredMediaRecord | null> {
    const existing = this.records.get(input.id);
    if (!existing) return null;
    const updated: StoredMediaRecord = {
      ...existing,
      title: input.title ?? existing.title,
      fitMode: input.fitMode ?? existing.fitMode,
      tags: input.tags ?? existing.tags,
      updatedAt: new Date().toISOString(),
    };
    this.records.set(input.id, updated);
    return updated;
  }

  async delete(id: string): Promise<StoredMediaRecord | null> {
    const existing = this.records.get(id) ?? null;
    if (existing) {
      this.records.delete(id);
    }
    return existing;
  }
}

class DrizzleMediaRepository implements MediaRepository {
  constructor(private readonly db: CueliaDatabase) {}

  async listByWorkspace(workspaceId: string, query?: string): Promise<MediaAsset[]> {
    const rows = await this.db
      .select()
      .from(mediaAsset)
      .where(eq(mediaAsset.workspaceId, workspaceId))
      .orderBy(desc(mediaAsset.createdAt));
    return rows
      .map(mapRow)
      .filter((r) => matchesQuery(r, query))
      .map(stripStorageKey);
  }

  async findById(id: string): Promise<StoredMediaRecord | null> {
    const [row] = await this.db
      .select()
      .from(mediaAsset)
      .where(eq(mediaAsset.id, id))
      .limit(1);
    return row ? mapRow(row) : null;
  }

  async create(input: {
    workspaceId: string;
    createdByUserId: string | null;
    title: string;
    fileName: string;
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
    width: number;
    height: number;
    fitMode: ImageFitMode;
    tags: string[];
  }): Promise<StoredMediaRecord> {
    const id = `med_${randomUUID().slice(0, 12)}`;
    const now = new Date();
    const [inserted] = await this.db
      .insert(mediaAsset)
      .values({
        id,
        workspaceId: input.workspaceId,
        title: input.title,
        fileName: input.fileName,
        storageKey: input.storageKey,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        width: input.width,
        height: input.height,
        fitMode: input.fitMode,
        tags: input.tags,
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return mapRow(inserted!);
  }

  async update(input: {
    id: string;
    title?: string;
    fitMode?: ImageFitMode;
    tags?: string[];
  }): Promise<StoredMediaRecord | null> {
    const existing = await this.findById(input.id);
    if (!existing) return null;
    const [updated] = await this.db
      .update(mediaAsset)
      .set({
        title: input.title ?? existing.title,
        fitMode: input.fitMode ?? existing.fitMode,
        tags: input.tags ?? existing.tags,
        updatedAt: new Date(),
      })
      .where(eq(mediaAsset.id, input.id))
      .returning();
    return updated ? mapRow(updated) : null;
  }

  async delete(id: string): Promise<StoredMediaRecord | null> {
    const [deleted] = await this.db
      .delete(mediaAsset)
      .where(eq(mediaAsset.id, id))
      .returning();
    return deleted ? mapRow(deleted) : null;
  }
}

export function createMediaRepository(db?: CueliaDatabase): MediaRepository {
  return db ? new DrizzleMediaRepository(db) : new MemoryMediaRepository();
}
