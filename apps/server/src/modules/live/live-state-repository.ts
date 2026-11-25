import { eq } from 'drizzle-orm';
import type { LiveStateSnapshot } from '../../../../../packages/contracts/src/index.js';
import type { CueliaDatabase } from '../../db/client.js';
import { liveState } from '../../db/schema.js';

export interface LiveStateRepository {
  listAll(): Promise<LiveStateSnapshot[]>;
  findByWorkspace(workspaceId: string): Promise<LiveStateSnapshot | null>;
  save(snapshot: LiveStateSnapshot): Promise<void>;
}

export class MemoryLiveStateRepository implements LiveStateRepository {
  private readonly store = new Map<string, LiveStateSnapshot>();

  async listAll(): Promise<LiveStateSnapshot[]> {
    return Array.from(this.store.values()).map((snap) => structuredClone(snap));
  }

  async findByWorkspace(workspaceId: string): Promise<LiveStateSnapshot | null> {
    const found = this.store.get(workspaceId);
    return found ? structuredClone(found) : null;
  }

  async save(snapshot: LiveStateSnapshot): Promise<void> {
    this.store.set(snapshot.workspaceId, structuredClone(snapshot));
  }
}

class DrizzleLiveStateRepository implements LiveStateRepository {
  constructor(private readonly db: CueliaDatabase) {}

  async listAll(): Promise<LiveStateSnapshot[]> {
    const rows = await this.db.select().from(liveState);
    return rows.map((row) => row.snapshot);
  }

  async findByWorkspace(workspaceId: string): Promise<LiveStateSnapshot | null> {
    const rows = await this.db
      .select()
      .from(liveState)
      .where(eq(liveState.workspaceId, workspaceId))
      .limit(1);
    return rows[0]?.snapshot ?? null;
  }

  async save(snapshot: LiveStateSnapshot): Promise<void> {
    const now = new Date();
    await this.db
      .insert(liveState)
      .values({
        workspaceId: snapshot.workspaceId,
        snapshot,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: liveState.workspaceId,
        set: {
          snapshot,
          updatedAt: now,
        },
      });
  }
}

export function createLiveStateRepository(db?: CueliaDatabase): LiveStateRepository {
  return db ? new DrizzleLiveStateRepository(db) : new MemoryLiveStateRepository();
}
