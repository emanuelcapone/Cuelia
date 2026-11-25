import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, inArray } from 'drizzle-orm';
import {
  isLocale,
  isThemeMode,
  isUserRole,
  type AuthUser,
  type Locale,
  type ShareGroupSummary,
  type ThemeMode,
  type UserRole,
  type WorkspaceConfig,
  type WorkspaceSummary,
} from '../../../../../packages/contracts/src/index.js';
import type { CueliaDatabase } from '../../db/client.js';
import { account, shareGroup, shareGroupMember, user, workspace } from '../../db/schema.js';

export interface MemoryAuthTables {
  [table: string]: Array<Record<string, unknown>>;
  user: Array<Record<string, unknown>>;
  session: Array<Record<string, unknown>>;
  account: Array<Record<string, unknown>>;
  verification: Array<Record<string, unknown>>;
  workspace: Array<Record<string, unknown>>;
  shareGroup: Array<Record<string, unknown>>;
  shareGroupMember: Array<Record<string, unknown>>;
}

export interface WorkspaceConfigPatch {
  name?: string;
  defaultTheme?: ThemeMode;
  allowRemoteControl?: boolean;
  stageViewEnabled?: boolean;
  sessionNote?: string;
}

export const SYNTHETIC_EMAIL_SUFFIX = '@users.cuelia.local';

export function isSyntheticEmail(email: string): boolean {
  return email.toLowerCase().endsWith(SYNTHETIC_EMAIL_SUFFIX);
}

export interface UserRepository {
  countUsers(): Promise<number>;
  countAdminsInWorkspace(workspaceId: string): Promise<number>;
  findById(id: string): Promise<AuthUser | null>;
  findByEmail(email: string): Promise<AuthUser | null>;
  findByUsername(username: string): Promise<AuthUser | null>;
  findByIdentifier(identifier: string): Promise<AuthUser | null>;
  findAuthEmailByIdentifier(identifier: string): Promise<string | null>;
  getCredentialPasswordHash(userId: string): Promise<string | null>;
  listUsersByWorkspace(workspaceId: string): Promise<AuthUser[]>;
  assignRoleAndWorkspace(
    id: string,
    role: UserRole,
    workspaceId: string,
    username?: string | null,
  ): Promise<AuthUser | null>;
  updateRole(id: string, role: UserRole): Promise<AuthUser | null>;
  updateLocale(id: string, locale: Locale): Promise<AuthUser | null>;
  deleteUser(id: string): Promise<boolean>;
  createWorkspace(name: string): Promise<WorkspaceConfig>;
  findWorkspaceById(workspaceId: string): Promise<WorkspaceConfig | null>;
  updateWorkspaceConfig(
    workspaceId: string,
    patch: WorkspaceConfigPatch,
  ): Promise<WorkspaceConfig | null>;
  getAccessibleWorkspaceIds(ownWorkspaceId: string): Promise<string[]>;
  listWorkspaceSummaries(ownWorkspaceId: string): Promise<WorkspaceSummary[]>;
  listShareGroupsForWorkspace(ownWorkspaceId: string): Promise<ShareGroupSummary[]>;
  linkWorkspacesInShareGroup(input: {
    groupName: string;
    entries: Array<{ workspaceId: string; verifiedByUserId: string }>;
  }): Promise<ShareGroupSummary>;
  leaveShareGroup(groupId: string, workspaceId: string): Promise<boolean>;
}

function toIsoString(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function normalizeUserRow(row: {
  id: unknown;
  name: unknown;
  username?: unknown;
  email: unknown;
  role: unknown;
  locale: unknown;
  workspaceId: unknown;
  createdAt: unknown;
}): AuthUser {
  const rawEmail = typeof row.email === 'string' ? row.email : '';
  const publicEmail = rawEmail && !isSyntheticEmail(rawEmail) ? rawEmail : null;
  const username =
    typeof row.username === 'string' && row.username.trim().length > 0
      ? row.username.trim().toLowerCase()
      : null;

  return {
    id: String(row.id),
    name: String(row.name),
    username,
    email: publicEmail,
    role: isUserRole(row.role) ? row.role : 'viewer',
    locale: isLocale(row.locale) ? row.locale : 'it',
    workspaceId: typeof row.workspaceId === 'string' ? row.workspaceId : '',
    createdAt: toIsoString(row.createdAt),
  };
}

function normalizeWorkspaceRow(row: {
  id: unknown;
  name: unknown;
  defaultTheme: unknown;
  allowRemoteControl: unknown;
  stageViewEnabled: unknown;
  sessionNote: unknown;
  createdAt: unknown;
  updatedAt: unknown;
}): WorkspaceConfig {
  return {
    id: String(row.id),
    name: String(row.name),
    defaultTheme: isThemeMode(row.defaultTheme) ? row.defaultTheme : 'dark',
    allowRemoteControl: Boolean(row.allowRemoteControl),
    stageViewEnabled: Boolean(row.stageViewEnabled),
    sessionNote: typeof row.sessionNote === 'string' ? row.sessionNote : '',
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

export class DrizzleUserRepository implements UserRepository {
  constructor(private readonly db: CueliaDatabase) {}

  async countUsers(): Promise<number> {
    const rows = await this.db.select({ value: count() }).from(user);
    return Number(rows[0]?.value ?? 0);
  }

  async countAdminsInWorkspace(workspaceId: string): Promise<number> {
    const rows = await this.db
      .select({ value: count() })
      .from(user)
      .where(and(eq(user.workspaceId, workspaceId), eq(user.role, 'admin')));
    return Number(rows[0]?.value ?? 0);
  }

  async findById(id: string): Promise<AuthUser | null> {
    const rows = await this.db
      .select({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        locale: user.locale,
        workspaceId: user.workspaceId,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(eq(user.id, id))
      .limit(1);
    return rows[0] ? normalizeUserRow(rows[0]) : null;
  }

  async findByEmail(email: string): Promise<AuthUser | null> {
    const rows = await this.db
      .select({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        locale: user.locale,
        workspaceId: user.workspaceId,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(eq(user.email, email.trim().toLowerCase()))
      .limit(1);
    return rows[0] ? normalizeUserRow(rows[0]) : null;
  }

  async findByUsername(username: string): Promise<AuthUser | null> {
    const normalized = username.trim().toLowerCase();
    const rows = await this.db
      .select({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        locale: user.locale,
        workspaceId: user.workspaceId,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(eq(user.username, normalized))
      .limit(1);
    return rows[0] ? normalizeUserRow(rows[0]) : null;
  }

  async findByIdentifier(identifier: string): Promise<AuthUser | null> {
    const normalized = identifier.trim().toLowerCase().replace(/^@/, '');
    if (!normalized) return null;
    if (normalized.includes('@')) {
      return this.findByEmail(normalized);
    }
    return this.findByUsername(normalized);
  }

  async findAuthEmailByIdentifier(identifier: string): Promise<string | null> {
    const normalized = identifier.trim().toLowerCase().replace(/^@/, '');
    if (!normalized) return null;
    const rows = await this.db
      .select({ email: user.email })
      .from(user)
      .where(normalized.includes('@') ? eq(user.email, normalized) : eq(user.username, normalized))
      .limit(1);
    return rows[0]?.email ?? null;
  }

  async getCredentialPasswordHash(userId: string): Promise<string | null> {
    const rows = await this.db
      .select({ password: account.password })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
      .limit(1);
    return rows[0]?.password ?? null;
  }

  async listUsersByWorkspace(workspaceId: string): Promise<AuthUser[]> {
    const rows = await this.db
      .select({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        locale: user.locale,
        workspaceId: user.workspaceId,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(eq(user.workspaceId, workspaceId))
      .orderBy(asc(user.createdAt));
    return rows.map(normalizeUserRow);
  }

  async assignRoleAndWorkspace(
    id: string,
    role: UserRole,
    workspaceId: string,
    username?: string | null,
  ): Promise<AuthUser | null> {
    const patch: Record<string, unknown> = { role, workspaceId, updatedAt: new Date() };
    if (username !== undefined) {
      patch.username = username ? username.trim().toLowerCase() : null;
    }
    const rows = await this.db
      .update(user)
      .set(patch)
      .where(eq(user.id, id))
      .returning({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        locale: user.locale,
        workspaceId: user.workspaceId,
        createdAt: user.createdAt,
      });
    return rows[0] ? normalizeUserRow(rows[0]) : null;
  }

  async updateRole(id: string, role: UserRole): Promise<AuthUser | null> {
    const rows = await this.db
      .update(user)
      .set({ role, updatedAt: new Date() })
      .where(eq(user.id, id))
      .returning({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        locale: user.locale,
        workspaceId: user.workspaceId,
        createdAt: user.createdAt,
      });
    return rows[0] ? normalizeUserRow(rows[0]) : null;
  }

  async updateLocale(id: string, locale: Locale): Promise<AuthUser | null> {
    const rows = await this.db
      .update(user)
      .set({ locale, updatedAt: new Date() })
      .where(eq(user.id, id))
      .returning({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        locale: user.locale,
        workspaceId: user.workspaceId,
        createdAt: user.createdAt,
      });
    return rows[0] ? normalizeUserRow(rows[0]) : null;
  }

  async deleteUser(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(user)
      .where(eq(user.id, id))
      .returning({ id: user.id });
    return deleted.length > 0;
  }

  async createWorkspace(name: string): Promise<WorkspaceConfig> {
    const now = new Date();
    const id = `ws_${randomUUID().replace(/-/g, '')}`;
    const rows = await this.db
      .insert(workspace)
      .values({
        id,
        name,
        defaultTheme: 'dark',
        allowRemoteControl: true,
        stageViewEnabled: true,
        sessionNote: '',
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return normalizeWorkspaceRow(rows[0]!);
  }

  async findWorkspaceById(workspaceId: string): Promise<WorkspaceConfig | null> {
    const rows = await this.db
      .select()
      .from(workspace)
      .where(eq(workspace.id, workspaceId))
      .limit(1);
    return rows[0] ? normalizeWorkspaceRow(rows[0]) : null;
  }

  async updateWorkspaceConfig(
    workspaceId: string,
    patch: WorkspaceConfigPatch,
  ): Promise<WorkspaceConfig | null> {
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.name !== undefined) updates.name = patch.name;
    if (patch.defaultTheme !== undefined) updates.defaultTheme = patch.defaultTheme;
    if (patch.allowRemoteControl !== undefined) {
      updates.allowRemoteControl = patch.allowRemoteControl;
    }
    if (patch.stageViewEnabled !== undefined) updates.stageViewEnabled = patch.stageViewEnabled;
    if (patch.sessionNote !== undefined) updates.sessionNote = patch.sessionNote;

    const rows = await this.db
      .update(workspace)
      .set(updates)
      .where(eq(workspace.id, workspaceId))
      .returning();
    return rows[0] ? normalizeWorkspaceRow(rows[0]) : null;
  }

  async getAccessibleWorkspaceIds(ownWorkspaceId: string): Promise<string[]> {
    const ids = new Set<string>([ownWorkspaceId]);
    const myMemberships = await this.db
      .select({ groupId: shareGroupMember.groupId })
      .from(shareGroupMember)
      .where(eq(shareGroupMember.workspaceId, ownWorkspaceId));

    const groupIds = myMemberships.map((m) => m.groupId);
    if (groupIds.length === 0) return [...ids];

    const peerMemberships = await this.db
      .select({ workspaceId: shareGroupMember.workspaceId })
      .from(shareGroupMember)
      .where(inArray(shareGroupMember.groupId, groupIds));

    for (const peer of peerMemberships) {
      ids.add(peer.workspaceId);
    }
    return [...ids];
  }

  async listWorkspaceSummaries(ownWorkspaceId: string): Promise<WorkspaceSummary[]> {
    const accessibleIds = await this.getAccessibleWorkspaceIds(ownWorkspaceId);
    if (accessibleIds.length === 0) return [];

    const [wsRows, memberUsers, groups] = await Promise.all([
      this.db
        .select()
        .from(workspace)
        .where(inArray(workspace.id, accessibleIds))
        .orderBy(asc(workspace.createdAt)),
      this.db
        .select({
          name: user.name,
          role: user.role,
          workspaceId: user.workspaceId,
        })
        .from(user)
        .where(inArray(user.workspaceId, accessibleIds)),
      this.listShareGroupsForWorkspace(ownWorkspaceId),
    ]);

    return wsRows.map((row) => {
      const normalized = normalizeWorkspaceRow(row);
      const usersInWs = memberUsers.filter((u) => u.workspaceId === normalized.id);
      const sharedViaGroupIds = groups
        .filter((g) => g.members.some((m) => m.workspaceId === normalized.id))
        .map((g) => g.id);
      return {
        ...normalized,
        isOwn: normalized.id === ownWorkspaceId,
        sharedViaGroupIds,
        adminNames: usersInWs.filter((u) => u.role === 'admin').map((u) => u.name),
        memberCount: usersInWs.length,
      };
    });
  }

  async listShareGroupsForWorkspace(ownWorkspaceId: string): Promise<ShareGroupSummary[]> {
    const myMemberships = await this.db
      .select({ groupId: shareGroupMember.groupId })
      .from(shareGroupMember)
      .where(eq(shareGroupMember.workspaceId, ownWorkspaceId));

    const groupIds = myMemberships.map((m) => m.groupId);
    if (groupIds.length === 0) return [];

    const [groupRows, memberRows] = await Promise.all([
      this.db
        .select()
        .from(shareGroup)
        .where(inArray(shareGroup.id, groupIds))
        .orderBy(asc(shareGroup.createdAt)),
      this.db
        .select({
          groupId: shareGroupMember.groupId,
          workspaceId: shareGroupMember.workspaceId,
          workspaceName: workspace.name,
          verifiedByUserId: shareGroupMember.verifiedByUserId,
          verifiedByName: user.name,
          joinedAt: shareGroupMember.joinedAt,
        })
        .from(shareGroupMember)
        .innerJoin(workspace, eq(shareGroupMember.workspaceId, workspace.id))
        .innerJoin(user, eq(shareGroupMember.verifiedByUserId, user.id))
        .where(inArray(shareGroupMember.groupId, groupIds))
        .orderBy(asc(shareGroupMember.joinedAt)),
    ]);

    return groupRows.map((g) => ({
      id: g.id,
      name: g.name,
      createdAt: toIsoString(g.createdAt),
      members: memberRows
        .filter((m) => m.groupId === g.id)
        .map((m) => ({
          workspaceId: m.workspaceId,
          workspaceName: m.workspaceName,
          verifiedByUserId: m.verifiedByUserId,
          verifiedByName: m.verifiedByName,
          joinedAt: toIsoString(m.joinedAt),
        })),
    }));
  }

  async linkWorkspacesInShareGroup(input: {
    groupName: string;
    entries: Array<{ workspaceId: string; verifiedByUserId: string }>;
  }): Promise<ShareGroupSummary> {
    const primaryWorkspaceId = input.entries[0]!.workspaceId;
    const existing = await this.db
      .select({ groupId: shareGroupMember.groupId })
      .from(shareGroupMember)
      .where(eq(shareGroupMember.workspaceId, primaryWorkspaceId))
      .limit(1);

    let groupId = existing[0]?.groupId;
    if (!groupId) {
      groupId = `sg_${randomUUID().replace(/-/g, '')}`;
      await this.db.insert(shareGroup).values({
        id: groupId,
        name: input.groupName,
        createdAt: new Date(),
      });
    }

    for (const entry of input.entries) {
      await this.db
        .insert(shareGroupMember)
        .values({
          id: `sgm_${randomUUID().replace(/-/g, '')}`,
          groupId,
          workspaceId: entry.workspaceId,
          verifiedByUserId: entry.verifiedByUserId,
          joinedAt: new Date(),
        })
        .onConflictDoNothing({
          target: [shareGroupMember.groupId, shareGroupMember.workspaceId],
        });
    }

    const groups = await this.listShareGroupsForWorkspace(primaryWorkspaceId);
    return groups.find((g) => g.id === groupId)!;
  }

  async leaveShareGroup(groupId: string, workspaceId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(shareGroupMember)
      .where(
        and(
          eq(shareGroupMember.groupId, groupId),
          eq(shareGroupMember.workspaceId, workspaceId),
        ),
      )
      .returning({ id: shareGroupMember.id });

    if (deleted.length === 0) return false;

    const remaining = await this.db
      .select({ value: count() })
      .from(shareGroupMember)
      .where(eq(shareGroupMember.groupId, groupId));

    if (Number(remaining[0]?.value ?? 0) < 2) {
      await this.db.delete(shareGroup).where(eq(shareGroup.id, groupId));
    }
    return true;
  }
}

export class MemoryUserRepository implements UserRepository {
  constructor(private readonly tables: MemoryAuthTables) {}

  async countUsers(): Promise<number> {
    return this.tables.user.length;
  }

  async countAdminsInWorkspace(workspaceId: string): Promise<number> {
    return this.tables.user.filter(
      (row) => row.workspaceId === workspaceId && row.role === 'admin',
    ).length;
  }

  async findById(id: string): Promise<AuthUser | null> {
    const row = this.tables.user.find((entry) => entry.id === id);
    if (!row) return null;
    return normalizeUserRow({
      id: row.id,
      name: row.name,
      username: row.username,
      email: row.email,
      role: row.role,
      locale: row.locale,
      workspaceId: row.workspaceId,
      createdAt: row.createdAt,
    });
  }

  async findByEmail(email: string): Promise<AuthUser | null> {
    const normalized = email.trim().toLowerCase();
    const row = this.tables.user.find(
      (entry) => typeof entry.email === 'string' && entry.email.toLowerCase() === normalized,
    );
    if (!row) return null;
    return this.findById(String(row.id));
  }

  async findByUsername(username: string): Promise<AuthUser | null> {
    const normalized = username.trim().toLowerCase();
    const row = this.tables.user.find(
      (entry) =>
        typeof entry.username === 'string' && entry.username.toLowerCase() === normalized,
    );
    if (!row) return null;
    return this.findById(String(row.id));
  }

  async findByIdentifier(identifier: string): Promise<AuthUser | null> {
    const normalized = identifier.trim().toLowerCase().replace(/^@/, '');
    if (!normalized) return null;
    if (normalized.includes('@')) {
      return this.findByEmail(normalized);
    }
    return this.findByUsername(normalized);
  }

  async findAuthEmailByIdentifier(identifier: string): Promise<string | null> {
    const normalized = identifier.trim().toLowerCase().replace(/^@/, '');
    if (!normalized) return null;
    const row = this.tables.user.find((entry) =>
      normalized.includes('@')
        ? typeof entry.email === 'string' && entry.email.toLowerCase() === normalized
        : typeof entry.username === 'string' && entry.username.toLowerCase() === normalized,
    );
    return typeof row?.email === 'string' ? row.email : null;
  }

  async getCredentialPasswordHash(userId: string): Promise<string | null> {
    const row = this.tables.account.find(
      (entry) => entry.userId === userId && entry.providerId === 'credential',
    );
    return typeof row?.password === 'string' ? row.password : null;
  }

  async listUsersByWorkspace(workspaceId: string): Promise<AuthUser[]> {
    return this.tables.user
      .filter((row) => row.workspaceId === workspaceId)
      .sort((a, b) => toIsoString(a.createdAt).localeCompare(toIsoString(b.createdAt)))
      .map((row) =>
        normalizeUserRow({
          id: row.id,
          name: row.name,
          username: row.username,
          email: row.email,
          role: row.role,
          locale: row.locale,
          workspaceId: row.workspaceId,
          createdAt: row.createdAt,
        }),
      );
  }

  async assignRoleAndWorkspace(
    id: string,
    role: UserRole,
    workspaceId: string,
    username?: string | null,
  ): Promise<AuthUser | null> {
    const row = this.tables.user.find((entry) => entry.id === id);
    if (!row) return null;
    row.role = role;
    row.workspaceId = workspaceId;
    if (username !== undefined) {
      row.username = username ? username.trim().toLowerCase() : null;
    }
    row.updatedAt = new Date();
    return this.findById(id);
  }

  async updateRole(id: string, role: UserRole): Promise<AuthUser | null> {
    const row = this.tables.user.find((entry) => entry.id === id);
    if (!row) return null;
    row.role = role;
    row.updatedAt = new Date();
    return this.findById(id);
  }

  async updateLocale(id: string, locale: Locale): Promise<AuthUser | null> {
    const row = this.tables.user.find((entry) => entry.id === id);
    if (!row) return null;
    row.locale = locale;
    row.updatedAt = new Date();
    return this.findById(id);
  }

  async deleteUser(id: string): Promise<boolean> {
    const index = this.tables.user.findIndex((entry) => entry.id === id);
    if (index === -1) return false;
    this.tables.user.splice(index, 1);
    this.tables.session = this.tables.session.filter((s) => s.userId !== id);
    this.tables.account = this.tables.account.filter((a) => a.userId !== id);
    return true;
  }

  async createWorkspace(name: string): Promise<WorkspaceConfig> {
    const now = new Date();
    const record: Record<string, unknown> = {
      id: `ws_${randomUUID().replace(/-/g, '')}`,
      name,
      defaultTheme: 'dark',
      allowRemoteControl: true,
      stageViewEnabled: true,
      sessionNote: '',
      createdAt: now,
      updatedAt: now,
    };
    this.tables.workspace.push(record);
    return normalizeWorkspaceRow({
      id: record.id,
      name: record.name,
      defaultTheme: record.defaultTheme,
      allowRemoteControl: record.allowRemoteControl,
      stageViewEnabled: record.stageViewEnabled,
      sessionNote: record.sessionNote,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  async findWorkspaceById(workspaceId: string): Promise<WorkspaceConfig | null> {
    const row = this.tables.workspace.find((entry) => entry.id === workspaceId);
    if (!row) return null;
    return normalizeWorkspaceRow({
      id: row.id,
      name: row.name,
      defaultTheme: row.defaultTheme,
      allowRemoteControl: row.allowRemoteControl,
      stageViewEnabled: row.stageViewEnabled,
      sessionNote: row.sessionNote,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  async updateWorkspaceConfig(
    workspaceId: string,
    patch: WorkspaceConfigPatch,
  ): Promise<WorkspaceConfig | null> {
    const row = this.tables.workspace.find((entry) => entry.id === workspaceId);
    if (!row) return null;
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.defaultTheme !== undefined) row.defaultTheme = patch.defaultTheme;
    if (patch.allowRemoteControl !== undefined) {
      row.allowRemoteControl = patch.allowRemoteControl;
    }
    if (patch.stageViewEnabled !== undefined) row.stageViewEnabled = patch.stageViewEnabled;
    if (patch.sessionNote !== undefined) row.sessionNote = patch.sessionNote;
    row.updatedAt = new Date();
    return this.findWorkspaceById(workspaceId);
  }

  async getAccessibleWorkspaceIds(ownWorkspaceId: string): Promise<string[]> {
    const ids = new Set<string>([ownWorkspaceId]);
    const myGroupIds = new Set(
      this.tables.shareGroupMember
        .filter((m) => m.workspaceId === ownWorkspaceId)
        .map((m) => String(m.groupId)),
    );
    for (const member of this.tables.shareGroupMember) {
      if (myGroupIds.has(String(member.groupId))) {
        ids.add(String(member.workspaceId));
      }
    }
    return [...ids];
  }

  async listWorkspaceSummaries(ownWorkspaceId: string): Promise<WorkspaceSummary[]> {
    const accessibleIds = new Set(await this.getAccessibleWorkspaceIds(ownWorkspaceId));
    const groups = await this.listShareGroupsForWorkspace(ownWorkspaceId);

    return this.tables.workspace
      .filter((row) => accessibleIds.has(String(row.id)))
      .sort((a, b) => toIsoString(a.createdAt).localeCompare(toIsoString(b.createdAt)))
      .map((row) => {
        const normalized = normalizeWorkspaceRow({
          id: row.id,
          name: row.name,
          defaultTheme: row.defaultTheme,
          allowRemoteControl: row.allowRemoteControl,
          stageViewEnabled: row.stageViewEnabled,
          sessionNote: row.sessionNote,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        });
        const usersInWs = this.tables.user.filter((u) => u.workspaceId === normalized.id);
        const sharedViaGroupIds = groups
          .filter((g) => g.members.some((m) => m.workspaceId === normalized.id))
          .map((g) => g.id);
        return {
          ...normalized,
          isOwn: normalized.id === ownWorkspaceId,
          sharedViaGroupIds,
          adminNames: usersInWs
            .filter((u) => u.role === 'admin')
            .map((u) => String(u.name)),
          memberCount: usersInWs.length,
        };
      });
  }

  async listShareGroupsForWorkspace(ownWorkspaceId: string): Promise<ShareGroupSummary[]> {
    const myGroupIds = new Set(
      this.tables.shareGroupMember
        .filter((m) => m.workspaceId === ownWorkspaceId)
        .map((m) => String(m.groupId)),
    );
    return this.tables.shareGroup
      .filter((g) => myGroupIds.has(String(g.id)))
      .sort((a, b) => toIsoString(a.createdAt).localeCompare(toIsoString(b.createdAt)))
      .map((g) => {
        const gid = String(g.id);
        const members = this.tables.shareGroupMember
          .filter((m) => m.groupId === gid)
          .sort((a, b) => toIsoString(a.joinedAt).localeCompare(toIsoString(b.joinedAt)))
          .map((m) => {
            const ws = this.tables.workspace.find((w) => w.id === m.workspaceId);
            const usr = this.tables.user.find((u) => u.id === m.verifiedByUserId);
            return {
              workspaceId: String(m.workspaceId),
              workspaceName: ws ? String(ws.name) : '',
              verifiedByUserId: String(m.verifiedByUserId),
              verifiedByName: usr ? String(usr.name) : '',
              joinedAt: toIsoString(m.joinedAt),
            };
          });
        return {
          id: gid,
          name: String(g.name),
          createdAt: toIsoString(g.createdAt),
          members,
        };
      });
  }

  async linkWorkspacesInShareGroup(input: {
    groupName: string;
    entries: Array<{ workspaceId: string; verifiedByUserId: string }>;
  }): Promise<ShareGroupSummary> {
    const primaryWorkspaceId = input.entries[0]!.workspaceId;
    const existingMember = this.tables.shareGroupMember.find(
      (m) => m.workspaceId === primaryWorkspaceId,
    );

    let groupId = existingMember ? String(existingMember.groupId) : '';
    if (!groupId) {
      groupId = `sg_${randomUUID().replace(/-/g, '')}`;
      this.tables.shareGroup.push({
        id: groupId,
        name: input.groupName,
        createdAt: new Date(),
      });
    }

    for (const entry of input.entries) {
      const alreadyIn = this.tables.shareGroupMember.some(
        (m) => m.groupId === groupId && m.workspaceId === entry.workspaceId,
      );
      if (!alreadyIn) {
        this.tables.shareGroupMember.push({
          id: `sgm_${randomUUID().replace(/-/g, '')}`,
          groupId,
          workspaceId: entry.workspaceId,
          verifiedByUserId: entry.verifiedByUserId,
          joinedAt: new Date(),
        });
      }
    }

    const groups = await this.listShareGroupsForWorkspace(primaryWorkspaceId);
    return groups.find((g) => g.id === groupId)!;
  }

  async leaveShareGroup(groupId: string, workspaceId: string): Promise<boolean> {
    const before = this.tables.shareGroupMember.length;
    this.tables.shareGroupMember = this.tables.shareGroupMember.filter(
      (m) => !(m.groupId === groupId && m.workspaceId === workspaceId),
    );
    if (this.tables.shareGroupMember.length === before) return false;

    const remaining = this.tables.shareGroupMember.filter((m) => m.groupId === groupId);
    if (remaining.length < 2) {
      this.tables.shareGroupMember = this.tables.shareGroupMember.filter(
        (m) => m.groupId !== groupId,
      );
      this.tables.shareGroup = this.tables.shareGroup.filter((g) => g.id !== groupId);
    }
    return true;
  }
}
