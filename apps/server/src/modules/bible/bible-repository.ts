import { randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import type { BibleTranslationSummary } from '../../../../../packages/contracts/src/index.js';
import type { CueliaDatabase } from '../../db/client.js';
import { bibleTranslation, type StoredBibleBook } from '../../db/schema.js';
import { BUILT_IN_BIBLES, type FullBibleTranslation } from './built-in-bibles.js';

export interface BibleRepository {
  listTranslations(workspaceId: string): Promise<BibleTranslationSummary[]>;
  findTranslation(id: string, accessibleWorkspaceIds: string[]): Promise<FullBibleTranslation | null>;
  createCustom(input: {
    workspaceId: string;
    createdByUserId: string | null;
    code: string;
    name: string;
    language: string;
    books: StoredBibleBook[];
  }): Promise<BibleTranslationSummary>;
  deleteCustom(id: string, accessibleWorkspaceIds: string[]): Promise<boolean>;
}

function countVerses(books: StoredBibleBook[]): number {
  let total = 0;
  for (const book of books) {
    for (const chapter of Object.values(book.chapters)) {
      total += Object.keys(chapter).length;
    }
  }
  return total;
}

function toSummary(t: FullBibleTranslation): BibleTranslationSummary {
  return {
    id: t.id,
    workspaceId: t.workspaceId,
    code: t.code,
    name: t.name,
    language: t.language,
    isBuiltIn: t.isBuiltIn,
    bookCount: t.books.length,
    verseCount: countVerses(t.books),
    createdAt: t.createdAt,
  };
}

function mapRow(row: typeof bibleTranslation.$inferSelect): FullBibleTranslation {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    code: row.code,
    name: row.name,
    language: row.language,
    isBuiltIn: false,
    books: Array.isArray(row.books) ? row.books : [],
    createdAt: row.createdAt.toISOString(),
  };
}

class MemoryBibleRepository implements BibleRepository {
  private readonly custom = new Map<string, FullBibleTranslation>();

  async listTranslations(workspaceId: string): Promise<BibleTranslationSummary[]> {
    const customList = [...this.custom.values()]
      .filter((t) => t.workspaceId === workspaceId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toSummary);
    return [...BUILT_IN_BIBLES.map(toSummary), ...customList];
  }

  async findTranslation(
    id: string,
    accessibleWorkspaceIds: string[],
  ): Promise<FullBibleTranslation | null> {
    const builtIn = BUILT_IN_BIBLES.find((b) => b.id === id);
    if (builtIn) return builtIn;
    const found = this.custom.get(id);
    if (!found || !found.workspaceId || !accessibleWorkspaceIds.includes(found.workspaceId)) {
      return null;
    }
    return found;
  }

  async createCustom(input: {
    workspaceId: string;
    createdByUserId: string | null;
    code: string;
    name: string;
    language: string;
    books: StoredBibleBook[];
  }): Promise<BibleTranslationSummary> {
    const created: FullBibleTranslation = {
      id: `bib_${randomUUID().slice(0, 12)}`,
      workspaceId: input.workspaceId,
      code: input.code,
      name: input.name,
      language: input.language,
      isBuiltIn: false,
      books: input.books,
      createdAt: new Date().toISOString(),
    };
    this.custom.set(created.id, created);
    return toSummary(created);
  }

  async deleteCustom(id: string, accessibleWorkspaceIds: string[]): Promise<boolean> {
    const found = this.custom.get(id);
    if (!found || !found.workspaceId || !accessibleWorkspaceIds.includes(found.workspaceId)) {
      return false;
    }
    return this.custom.delete(id);
  }
}

class DrizzleBibleRepository implements BibleRepository {
  constructor(private readonly db: CueliaDatabase) {}

  async listTranslations(workspaceId: string): Promise<BibleTranslationSummary[]> {
    const rows = await this.db
      .select()
      .from(bibleTranslation)
      .where(eq(bibleTranslation.workspaceId, workspaceId))
      .orderBy(desc(bibleTranslation.createdAt));
    return [...BUILT_IN_BIBLES.map(toSummary), ...rows.map((r) => toSummary(mapRow(r)))];
  }

  async findTranslation(
    id: string,
    accessibleWorkspaceIds: string[],
  ): Promise<FullBibleTranslation | null> {
    const builtIn = BUILT_IN_BIBLES.find((b) => b.id === id);
    if (builtIn) return builtIn;
    const [row] = await this.db
      .select()
      .from(bibleTranslation)
      .where(eq(bibleTranslation.id, id))
      .limit(1);
    if (!row || !accessibleWorkspaceIds.includes(row.workspaceId)) {
      return null;
    }
    return mapRow(row);
  }

  async createCustom(input: {
    workspaceId: string;
    createdByUserId: string | null;
    code: string;
    name: string;
    language: string;
    books: StoredBibleBook[];
  }): Promise<BibleTranslationSummary> {
    const id = `bib_${randomUUID().slice(0, 12)}`;
    const now = new Date();
    const [inserted] = await this.db
      .insert(bibleTranslation)
      .values({
        id,
        workspaceId: input.workspaceId,
        code: input.code,
        name: input.name,
        language: input.language,
        books: input.books,
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return toSummary(mapRow(inserted!));
  }

  async deleteCustom(id: string, accessibleWorkspaceIds: string[]): Promise<boolean> {
    const [row] = await this.db
      .select()
      .from(bibleTranslation)
      .where(eq(bibleTranslation.id, id))
      .limit(1);
    if (!row || !accessibleWorkspaceIds.includes(row.workspaceId)) {
      return false;
    }
    const deleted = await this.db
      .delete(bibleTranslation)
      .where(eq(bibleTranslation.id, id))
      .returning({ id: bibleTranslation.id });
    return deleted.length > 0;
  }
}

export function createBibleRepository(db?: CueliaDatabase): BibleRepository {
  return db ? new DrizzleBibleRepository(db) : new MemoryBibleRepository();
}
