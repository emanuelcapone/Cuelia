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
  username: string | null;
  email: string | null;
  role: UserRole;
  locale: Locale;
  workspaceId: string;
  createdAt: string;
}

export function formatUserIdentifier(user: Pick<AuthUser, 'username' | 'email'>): string {
  if (user.username && user.email) {
    return `@${user.username} · ${user.email}`;
  }
  if (user.username) {
    return `@${user.username}`;
  }
  return user.email ?? '';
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

/* ── RF-02: Slide layout & deterministic slide generation ─────────────────── */

export type SlideTextAlign = 'left' | 'center' | 'right';
export type SlideFontSize = 'sm' | 'md' | 'lg' | 'xl';

export interface SlideLayoutConfig {
  maxLinesPerSlide: number;
  splitOnBlankLine: boolean;
  showSectionLabel: boolean;
  textAlign: SlideTextAlign;
  fontSize: SlideFontSize;
  uppercase: boolean;
}

export const DEFAULT_SLIDE_LAYOUT: SlideLayoutConfig = {
  maxLinesPerSlide: 4,
  splitOnBlankLine: true,
  showSectionLabel: false,
  textAlign: 'center',
  fontSize: 'lg',
  uppercase: false,
};

export interface Slide {
  id: string;
  text: string;
  sectionId?: string;
  sectionLabel?: string;
  sectionType?: SongSectionType;
  slideNumber?: number;
  totalSlides?: number;
  imageUrl?: string;
  imageFit?: ImageFitMode;
}

function splitTextIntoSlideChunks(rawText: string, layout: SlideLayoutConfig): string[] {
  const maxLines = Math.max(1, Math.min(12, Math.floor(layout.maxLinesPerSlide || 4)));
  const normalized = rawText.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  // Manual slide breaks are lines consisting solely of `---` (or more dashes).
  const manualBlocks = normalized.split(/\n[ \t]*-{3,}[ \t]*\n/g);
  const chunks: string[] = [];

  for (const manualBlock of manualBlocks) {
    const subBlocks = layout.splitOnBlankLine
      ? manualBlock.split(/\n[ \t]*\n+/g)
      : [manualBlock];

    for (const block of subBlocks) {
      const lines = block
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && !/^-{3,}$/.test(line));

      if (lines.length === 0) continue;

      for (let i = 0; i < lines.length; i += maxLines) {
        const slice = lines.slice(i, i + maxLines).join('\n');
        chunks.push(layout.uppercase ? slice.toUpperCase() : slice);
      }
    }
  }

  return chunks;
}

export function generateSongSlides(
  sections: SongSection[],
  order: string[],
  layout: SlideLayoutConfig = DEFAULT_SLIDE_LAYOUT,
): Slide[] {
  const byId = new Map<string, SongSection>();
  for (const section of sections) {
    byId.set(section.id, section);
  }

  const effectiveOrder =
    order.length > 0 ? order.filter((id) => byId.has(id)) : sections.map((s) => s.id);
  const sequence = effectiveOrder.length > 0 ? effectiveOrder : sections.map((s) => s.id);

  const slides: Slide[] = [];
  for (let seqIndex = 0; seqIndex < sequence.length; seqIndex += 1) {
    const secId = sequence[seqIndex]!;
    const section = byId.get(secId);
    if (!section) continue;
    const chunks = splitTextIntoSlideChunks(section.lyrics, layout);
    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
      slides.push({
        id: `${section.id}_${seqIndex}_${chunkIndex}`,
        text: chunks[chunkIndex]!,
        sectionId: section.id,
        sectionLabel: section.label,
        sectionType: section.type,
      });
    }
  }

  return slides.map((slide, idx) => ({
    ...slide,
    slideNumber: idx + 1,
    totalSlides: slides.length,
  }));
}

export function generateCustomSlides(
  body: string,
  label: string,
  layout: SlideLayoutConfig = DEFAULT_SLIDE_LAYOUT,
): Slide[] {
  const chunks = splitTextIntoSlideChunks(body, layout);
  return chunks.map((text, idx) => ({
    id: `custom_${idx}`,
    text,
    sectionLabel: label,
    slideNumber: idx + 1,
    totalSlides: chunks.length,
  }));
}

/* ── RF-06: Themes & output-specific styling ──────────────────────────────── */

export const THEME_FONT_FAMILIES = ['sans', 'serif', 'mono', 'display'] as const;
export type ThemeFontFamily = (typeof THEME_FONT_FAMILIES)[number];

export const THEME_BACKGROUND_TYPES = ['solid', 'gradient', 'image'] as const;
export type ThemeBackgroundType = (typeof THEME_BACKGROUND_TYPES)[number];

export const IMAGE_FIT_MODES = ['contain', 'cover', 'fill'] as const;
export type ImageFitMode = (typeof IMAGE_FIT_MODES)[number];

export function isThemeFontFamily(value: unknown): value is ThemeFontFamily {
  return typeof value === 'string' && (THEME_FONT_FAMILIES as readonly string[]).includes(value);
}

export function isThemeBackgroundType(value: unknown): value is ThemeBackgroundType {
  return typeof value === 'string' && (THEME_BACKGROUND_TYPES as readonly string[]).includes(value);
}

export function isImageFitMode(value: unknown): value is ImageFitMode {
  return typeof value === 'string' && (IMAGE_FIT_MODES as readonly string[]).includes(value);
}

export interface ThemeOutputStyle {
  backgroundType: ThemeBackgroundType;
  backgroundColor: string;
  backgroundGradientEnd: string;
  backgroundImageId: string | null;
  backgroundImageUrl?: string | null;
  overlayOpacity: number;
  textColor: string;
  accentColor: string;
  fontFamily: ThemeFontFamily;
  fontSizeScale: number;
  lineHeight: number;
  paddingPercent: number;
  textAlign: SlideTextAlign;
  textShadow: boolean;
  showSectionLabel: boolean;
  showReference: boolean;
}

export const DEFAULT_MAIN_THEME_STYLE: ThemeOutputStyle = {
  backgroundType: 'solid',
  backgroundColor: '#000000',
  backgroundGradientEnd: '#0f172a',
  backgroundImageId: null,
  backgroundImageUrl: null,
  overlayOpacity: 0.45,
  textColor: '#ffffff',
  accentColor: '#38bdf8',
  fontFamily: 'sans',
  fontSizeScale: 1,
  lineHeight: 1.2,
  paddingPercent: 6,
  textAlign: 'center',
  textShadow: true,
  showSectionLabel: false,
  showReference: true,
};

export const DEFAULT_STAGE_THEME_STYLE: ThemeOutputStyle = {
  backgroundType: 'solid',
  backgroundColor: '#020617',
  backgroundGradientEnd: '#0f172a',
  backgroundImageId: null,
  backgroundImageUrl: null,
  overlayOpacity: 0.5,
  textColor: '#f8fafc',
  accentColor: '#fbbf24',
  fontFamily: 'sans',
  fontSizeScale: 1,
  lineHeight: 1.25,
  paddingPercent: 4,
  textAlign: 'left',
  textShadow: false,
  showSectionLabel: true,
  showReference: true,
};

export interface PresentationTheme {
  id: string;
  workspaceId: string;
  name: string;
  isDefault: boolean;
  mainStyle: ThemeOutputStyle;
  stageStyle: ThemeOutputStyle;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface PresentationThemeInput {
  name: string;
  isDefault?: boolean;
  mainStyle: ThemeOutputStyle;
  stageStyle: ThemeOutputStyle;
}

/* ── RF-07: Bible translations, passages & search ─────────────────────────── */

export interface BibleVerse {
  bookId: string;
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface BibleBookSummary {
  id: string;
  name: string;
  aliases: string[];
  chapters: number[];
}

export interface BibleTranslationSummary {
  id: string;
  workspaceId: string | null;
  code: string;
  name: string;
  language: string;
  isBuiltIn: boolean;
  bookCount: number;
  verseCount: number;
  createdAt: string;
}

export interface BiblePassageResult {
  translationId: string;
  translationCode: string;
  translationName: string;
  bookId: string;
  bookName: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
  reference: string;
  verses: BibleVerse[];
}

export type BibleImportFormat = 'auto' | 'json' | 'zefania_xml' | 'osis_xml';

/* ── RF-08: Media / Image library ─────────────────────────────────────────── */

export interface MediaAsset {
  id: string;
  workspaceId: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  fitMode: ImageFitMode;
  tags: string[];
  url: string;
  createdAt: string;
  updatedAt: string;
}

/* ── RF-03: Schedules & schedule-local item snapshots ─────────────────────── */

export const SCHEDULE_ITEM_KINDS = ['song', 'custom_text', 'bible', 'image'] as const;
export type ScheduleItemKind = (typeof SCHEDULE_ITEM_KINDS)[number];

export function isScheduleItemKind(value: unknown): value is ScheduleItemKind {
  return typeof value === 'string' && (SCHEDULE_ITEM_KINDS as readonly string[]).includes(value);
}

export interface ScheduleSongSnapshot {
  author: string;
  language: string;
  musicalKey: string;
  sections: SongSection[];
  order: string[];
}

export interface ScheduleItem {
  id: string;
  kind: ScheduleItemKind;
  title: string;
  subtitle: string;
  notes: string;
  songId: string | null;
  songSnapshot: ScheduleSongSnapshot | null;
  customBody: string;
  layout: SlideLayoutConfig;
  themeId?: string | null;
  mediaId?: string | null;
  mediaUrl?: string | null;
  imageFit?: ImageFitMode;
}

export interface Schedule {
  id: string;
  workspaceId: string;
  title: string;
  serviceDate: string;
  notes: string;
  items: ScheduleItem[];
  archived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleInput {
  title: string;
  serviceDate?: string;
  notes?: string;
  items: ScheduleItem[];
}

export function generateScheduleItemSlides(item: ScheduleItem): Slide[] {
  if (item.kind === 'image' && item.mediaUrl) {
    return [
      {
        id: `image_${item.id}`,
        text: item.customBody || '',
        sectionLabel: item.title,
        slideNumber: 1,
        totalSlides: 1,
        imageUrl: item.mediaUrl,
        imageFit: item.imageFit ?? 'contain',
      },
    ];
  }
  if (item.kind === 'song' && item.songSnapshot) {
    return generateSongSlides(item.songSnapshot.sections, item.songSnapshot.order, item.layout);
  }
  return generateCustomSlides(item.customBody, item.title, item.layout);
}

export function biblePassageToScheduleItem(
  passage: BiblePassageResult,
  options: { versesPerSlide?: number; showVerseNumbers?: boolean; itemId?: string } = {},
): ScheduleItem {
  const perSlide = Math.max(1, Math.min(6, Math.floor(options.versesPerSlide ?? 2)));
  const showNumbers = options.showVerseNumbers ?? true;
  const groups: string[] = [];

  for (let i = 0; i < passage.verses.length; i += perSlide) {
    const slice = passage.verses.slice(i, i + perSlide);
    const block = slice
      .map((v) => (showNumbers ? `${v.verse} ${v.text}` : v.text))
      .join('\n');
    if (block) groups.push(block);
  }

  return {
    id: options.itemId ?? `bible_${passage.bookId}_${passage.chapter}_${passage.startVerse}`,
    kind: 'bible',
    title: passage.reference,
    subtitle: `${passage.reference} (${passage.translationCode})`,
    notes: passage.translationName,
    songId: null,
    songSnapshot: null,
    customBody: groups.join('\n---\n'),
    layout: {
      ...DEFAULT_SLIDE_LAYOUT,
      maxLinesPerSlide: 8,
      splitOnBlankLine: false,
      showSectionLabel: true,
    },
    themeId: null,
    mediaId: null,
    mediaUrl: null,
  };
}

export function mediaAssetToScheduleItem(
  asset: MediaAsset,
  options: { itemId?: string } = {},
): ScheduleItem {
  return {
    id: options.itemId ?? `img_${asset.id}`,
    kind: 'image',
    title: asset.title,
    subtitle: asset.fileName,
    notes: '',
    songId: null,
    songSnapshot: null,
    customBody: '',
    layout: { ...DEFAULT_SLIDE_LAYOUT },
    themeId: null,
    mediaId: asset.id,
    mediaUrl: asset.url,
    imageFit: asset.fitMode,
  };
}

/* ── RF-04, RF-05 & RF-10: Live session state, commands & display registry ── */

export const LIVE_OUTPUT_MODES = ['normal', 'black', 'clear', 'logo'] as const;
export type LiveOutputMode = (typeof LIVE_OUTPUT_MODES)[number];

export function isLiveOutputMode(value: unknown): value is LiveOutputMode {
  return typeof value === 'string' && (LIVE_OUTPUT_MODES as readonly string[]).includes(value);
}

export interface ConnectedDisplay {
  id: string;
  profile: OutputProfile;
  label: string;
  workspaceId: string;
  connectedAt: string;
}

export interface LiveStateSnapshot {
  workspaceId: string;
  version: number;
  scheduleId: string | null;
  scheduleTitle: string;
  itemId: string | null;
  itemKind: ScheduleItemKind | null;
  itemTitle: string;
  itemSubtitle: string;
  slides: Slide[];
  slideIndex: number;
  layout: SlideLayoutConfig;
  activeTheme: PresentationTheme | null;
  outputMode: LiveOutputMode;
  logoTitle: string;
  stageMessage: string;
  updatedAt: string;
  updatedByName: string;
}

export type LiveCommandAction =
  | 'go_live'
  | 'next'
  | 'prev'
  | 'goto'
  | 'set_mode'
  | 'set_theme'
  | 'set_stage_message'
  | 'clear_live'
  | 'assign_display_profile';

export interface LiveCommandPayload {
  workspaceId?: string;
  action: LiveCommandAction;
  scheduleId?: string | null;
  scheduleTitle?: string;
  item?: ScheduleItem;
  slideIndex?: number;
  outputMode?: LiveOutputMode;
  themeId?: string | null;
  stageMessage?: string;
  displayId?: string;
  profile?: OutputProfile;
}

export interface LiveCommandAck {
  ok: boolean;
  error?: string;
  role?: UserRole;
  state?: LiveStateSnapshot;
  displays?: ConnectedDisplay[];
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
  remove?(key: string): Promise<void>;
}

/* ── RNF-08: Workspace backup & restore (songs, schedules, themes, settings) ─ */

export interface WorkspaceBackupBundle {
  format: 'cuelia-workspace-backup';
  version: 1;
  exportedAt: string;
  workspace: {
    name: string;
    defaultTheme: 'dark' | 'light';
    allowRemoteControl: boolean;
    stageViewEnabled: boolean;
    sessionNote: string;
  };
  songs: SongInput[];
  schedules: ScheduleInput[];
  themes: PresentationThemeInput[];
}

export interface WorkspaceBackupRestoreResult {
  restoredSongs: number;
  restoredSchedules: number;
  restoredThemes: number;
  updatedSettings: boolean;
}
