import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type { Schedule, ScheduleItem } from '../../../../../packages/contracts/src/index.js';
import type { CueliaDatabase } from '../../db/client.js';
import { schedule } from '../../db/schema.js';
import { normalizeSearchText } from '../songs/song-parser.js';
import type { ValidatedScheduleData } from './schedule-validator.js';

export interface ListSchedulesFilter {
  workspaceId: string;
  query?: string;
  includeArchived?: boolean;
}

export type UpdateScheduleResult =
  | { ok: true; schedule: Schedule }
  | { ok: false; code: 'NOT_FOUND' | 'VERSION_CONFLICT' };

export interface ScheduleRepository {
  listSchedules(filter: ListSchedulesFilter): Promise<Schedule[]>;
  findById(id: string): Promise<Schedule | null>;
  createSchedule(input: {
    workspaceId: string;
    createdByUserId: string;
    data: ValidatedScheduleData;
  }): Promise<Schedule>;
  updateSchedule(input: {
    id: string;
    data: ValidatedScheduleData;
    expectedVersion?: number;
  }): Promise<UpdateScheduleResult>;
  duplicateSchedule(input: {
    id: string;
    createdByUserId: string;
    copySuffix: string;
  }): Promise<Schedule | null>;
  setArchived(id: string, archived: boolean): Promise<Schedule | null>;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function cloneItems(items: ScheduleItem[]): ScheduleItem[] {
  return items.map((item) => ({
    ...item,
    layout: { ...item.layout },
    songSnapshot: item.songSnapshot
      ? {
          ...item.songSnapshot,
          sections: item.songSnapshot.sections.map((s) => ({ ...s })),
          order: [...item.songSnapshot.order],
        }
      : null,
  }));
}

function normalizeScheduleRow(row: {
  id: string;
  workspaceId: string;
  title: string;
  serviceDate: string;
  notes: string;
  items: ScheduleItem[];
  archived: boolean;
  version: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}): Schedule {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    serviceDate: row.serviceDate,
    notes: row.notes,
    items: Array.isArray(row.items) ? cloneItems(row.items) : [],
    archived: Boolean(row.archived),
    version: Number(row.version ?? 1),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function matchesQuery(entry: Schedule, query?: string): boolean {
  if (!query || !query.trim()) return true;
  const terms = normalizeSearchText(query).split(' ').filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = normalizeSearchText(
    [
      entry.title,
      entry.serviceDate,
      entry.notes,
      ...entry.items.map((item) => `${item.title} ${item.subtitle}`),
    ].join(' '),
  );
  return terms.every((term) => haystack.includes(term));
}

export class DrizzleScheduleRepository implements ScheduleRepository {
  constructor(private readonly db: CueliaDatabase) {}

  async listSchedules(filter: ListSchedulesFilter): Promise<Schedule[]> {
    const conditions = [eq(schedule.workspaceId, filter.workspaceId)];
    if (!filter.includeArchived) {
      conditions.push(eq(schedule.archived, false));
    }
    const rows = await this.db
      .select()
      .from(schedule)
      .where(and(...conditions))
      .orderBy(desc(schedule.updatedAt));

    return rows.map(normalizeScheduleRow).filter((item) => matchesQuery(item, filter.query));
  }

  async findById(id: string): Promise<Schedule | null> {
    const rows = await this.db.select().from(schedule).where(eq(schedule.id, id)).limit(1);
    return rows[0] ? normalizeScheduleRow(rows[0]) : null;
  }

  async createSchedule(input: {
    workspaceId: string;
    createdByUserId: string;
    data: ValidatedScheduleData;
  }): Promise<Schedule> {
    const now = new Date();
    const id = `sch_${randomUUID().replace(/-/g, '')}`;
    const rows = await this.db
      .insert(schedule)
      .values({
        id,
        workspaceId: input.workspaceId,
        title: input.data.title,
        serviceDate: input.data.serviceDate,
        notes: input.data.notes,
        items: cloneItems(input.data.items),
        archived: false,
        version: 1,
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return normalizeScheduleRow(rows[0]!);
  }

  async updateSchedule(input: {
    id: string;
    data: ValidatedScheduleData;
    expectedVersion?: number;
  }): Promise<UpdateScheduleResult> {
    const existing = await this.findById(input.id);
    if (!existing) return { ok: false, code: 'NOT_FOUND' };
    if (input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      return { ok: false, code: 'VERSION_CONFLICT' };
    }

    const whereClause =
      input.expectedVersion !== undefined
        ? and(eq(schedule.id, input.id), eq(schedule.version, input.expectedVersion))
        : eq(schedule.id, input.id);

    const rows = await this.db
      .update(schedule)
      .set({
        title: input.data.title,
        serviceDate: input.data.serviceDate,
        notes: input.data.notes,
        items: cloneItems(input.data.items),
        version: existing.version + 1,
        updatedAt: new Date(),
      })
      .where(whereClause)
      .returning();

    if (!rows[0]) {
      return { ok: false, code: 'VERSION_CONFLICT' };
    }
    return { ok: true, schedule: normalizeScheduleRow(rows[0]) };
  }

  async duplicateSchedule(input: {
    id: string;
    createdByUserId: string;
    copySuffix: string;
  }): Promise<Schedule | null> {
    const original = await this.findById(input.id);
    if (!original) return null;
    return this.createSchedule({
      workspaceId: original.workspaceId,
      createdByUserId: input.createdByUserId,
      data: {
        title: `${original.title} (${input.copySuffix})`.slice(0, 160),
        serviceDate: original.serviceDate,
        notes: original.notes,
        items: cloneItems(original.items),
      },
    });
  }

  async setArchived(id: string, archived: boolean): Promise<Schedule | null> {
    const existing = await this.findById(id);
    if (!existing) return null;
    const rows = await this.db
      .update(schedule)
      .set({
        archived,
        version: existing.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(schedule.id, id))
      .returning();
    return rows[0] ? normalizeScheduleRow(rows[0]) : null;
  }
}

interface MemoryScheduleRecord {
  id: string;
  workspaceId: string;
  title: string;
  serviceDate: string;
  notes: string;
  items: ScheduleItem[];
  archived: boolean;
  version: number;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

export class MemoryScheduleRepository implements ScheduleRepository {
  private readonly records: MemoryScheduleRecord[] = [];

  async listSchedules(filter: ListSchedulesFilter): Promise<Schedule[]> {
    return this.records
      .filter((r) => r.workspaceId === filter.workspaceId && (filter.includeArchived || !r.archived))
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map(normalizeScheduleRow)
      .filter((item) => matchesQuery(item, filter.query));
  }

  async findById(id: string): Promise<Schedule | null> {
    const found = this.records.find((r) => r.id === id);
    return found ? normalizeScheduleRow(found) : null;
  }

  async createSchedule(input: {
    workspaceId: string;
    createdByUserId: string;
    data: ValidatedScheduleData;
  }): Promise<Schedule> {
    const now = new Date();
    const record: MemoryScheduleRecord = {
      id: `sch_${randomUUID().replace(/-/g, '')}`,
      workspaceId: input.workspaceId,
      title: input.data.title,
      serviceDate: input.data.serviceDate,
      notes: input.data.notes,
      items: cloneItems(input.data.items),
      archived: false,
      version: 1,
      createdByUserId: input.createdByUserId,
      createdAt: now,
      updatedAt: now,
    };
    this.records.push(record);
    return normalizeScheduleRow(record);
  }

  async updateSchedule(input: {
    id: string;
    data: ValidatedScheduleData;
    expectedVersion?: number;
  }): Promise<UpdateScheduleResult> {
    const record = this.records.find((r) => r.id === input.id);
    if (!record) return { ok: false, code: 'NOT_FOUND' };
    if (input.expectedVersion !== undefined && record.version !== input.expectedVersion) {
      return { ok: false, code: 'VERSION_CONFLICT' };
    }
    record.title = input.data.title;
    record.serviceDate = input.data.serviceDate;
    record.notes = input.data.notes;
    record.items = cloneItems(input.data.items);
    record.version += 1;
    record.updatedAt = new Date();
    return { ok: true, schedule: normalizeScheduleRow(record) };
  }

  async duplicateSchedule(input: {
    id: string;
    createdByUserId: string;
    copySuffix: string;
  }): Promise<Schedule | null> {
    const original = await this.findById(input.id);
    if (!original) return null;
    return this.createSchedule({
      workspaceId: original.workspaceId,
      createdByUserId: input.createdByUserId,
      data: {
        title: `${original.title} (${input.copySuffix})`.slice(0, 160),
        serviceDate: original.serviceDate,
        notes: original.notes,
        items: cloneItems(original.items),
      },
    });
  }

  async setArchived(id: string, archived: boolean): Promise<Schedule | null> {
    const record = this.records.find((r) => r.id === id);
    if (!record) return null;
    record.archived = archived;
    record.version += 1;
    record.updatedAt = new Date();
    return normalizeScheduleRow(record);
  }
}

export function createScheduleRepository(db?: CueliaDatabase): ScheduleRepository {
  return db ? new DrizzleScheduleRepository(db) : new MemoryScheduleRepository();
}
