/** Contratti condivisi: nessuna dipendenza da React, Fastify o storage. */
export type OutputProfile = 'main' | 'stage';
export type Locale = 'it' | 'en';
export type ThemeMode = 'dark' | 'light';

export const USER_ROLES = ['admin', 'operator', 'remote', 'viewer'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export type Permission =
  | 'users:manage'
  | 'library:write'
  | 'schedule:write'
  | 'live:control'
  | 'display:view';

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  admin: ['users:manage', 'library:write', 'schedule:write', 'live:control', 'display:view'],
  operator: ['library:write', 'schedule:write', 'live:control', 'display:view'],
  remote: ['live:control', 'display:view'],
  viewer: ['display:view'],
};

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

export function isLocale(value: unknown): value is Locale {
  return value === 'it' || value === 'en';
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'dark' || value === 'light';
}

export function getRolePermissions(role: UserRole): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export interface WorkspaceConfig {
  id: string;
  name: string;
  defaultTheme: ThemeMode;
  allowRemoteControl: boolean;
  stageViewEnabled: boolean;
  sessionNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSummary extends WorkspaceConfig {
  isOwn: boolean;
  sharedViaGroupIds: string[];
  adminNames: string[];
  memberCount: number;
}

export interface ShareGroupMemberSummary {
  workspaceId: string;
  workspaceName: string;
  verifiedByUserId: string;
  verifiedByName: string;
  joinedAt: string;
}

export interface ShareGroupSummary {
  id: string;
  name: string;
  createdAt: string;
  members: ShareGroupMemberSummary[];
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  locale: Locale;
  workspaceId: string;
  createdAt: string;
}

export interface SessionInfo {
  user: AuthUser;
  workspace: WorkspaceConfig;
  permissions: Permission[];
}

export interface ServerReadyPayload {
  protocolVersion: 1;
  authenticated: boolean;
  role: UserRole;
  workspaceIds: string[];
}

export const SONG_SECTION_TYPES = [
  'verse',
  'chorus',
  'pre_chorus',
  'bridge',
  'intro',
  'outro',
  'tag',
] as const;

export type SongSectionType = (typeof SONG_SECTION_TYPES)[number];

export function isSongSectionType(value: unknown): value is SongSectionType {
  return typeof value === 'string' && (SONG_SECTION_TYPES as readonly string[]).includes(value);
}

export interface SongSection {
  id: string;
  type: SongSectionType;
  label: string;
  lyrics: string;
}

export interface Song {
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
  archived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SongInput {
  title: string;
  author?: string;
  language?: string;
  musicalKey?: string;
  copyright?: string;
  ccliNumber?: string;
  notes?: string;
  tags?: string[];
  sections: SongSection[];
  defaultOrder?: string[];
}

export type SongImportFormat = 'auto' | 'openlyrics_xml' | 'chordpro' | 'json';

export interface Slide {
  id: string;
  text: string;
}

export interface SpeechToTextProvider {
  transcribe(
    audio: AsyncIterable<Uint8Array>,
    signal: AbortSignal,
  ): AsyncIterable<{ text: string; final: boolean }>;
}

export interface MediaStorage {
  read(key: string): Promise<Uint8Array>;
  write(key: string, data: Uint8Array): Promise<void>;
}
