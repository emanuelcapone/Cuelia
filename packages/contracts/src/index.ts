/** Contratti condivisi: nessuna dipendenza da React, Fastify o storage. */
export const OUTPUT_PROFILES = ['main', 'stage', 'obs', 'lyrics'] as const;
export type OutputProfile = (typeof OUTPUT_PROFILES)[number];

export function isOutputProfile(value: unknown): value is OutputProfile {
  return typeof value === 'string' && (OUTPUT_PROFILES as readonly string[]).includes(value);
}

export const LAUNCH_LINK_TARGETS = ['remote', 'main', 'stage', 'obs', 'lyrics'] as const;
export type LaunchLinkTarget = (typeof LAUNCH_LINK_TARGETS)[number];

export function isLaunchLinkTarget(value: unknown): value is LaunchLinkTarget {
  return typeof value === 'string' && (LAUNCH_LINK_TARGETS as readonly string[]).includes(value);
}

export function buildLaunchLinkPath(target: LaunchLinkTarget, workspaceId: string): string {
  const encodedWorkspace = encodeURIComponent(workspaceId);
  return target === 'remote'
    ? `/remote?workspace=${encodedWorkspace}`
    : `/display/${target}?workspace=${encodedWorkspace}`;
}

export interface LaunchLinkEntry {
  target: LaunchLinkTarget;
  path: string;
  url: string;
  qrSvg: string;
}

export interface LiveLaunchLinksResponse {
  workspaceId: string;
  baseUrl: string;
  isLoopbackRequest: boolean;
  detectedLanUrls: string[];
  links: LaunchLinkEntry[];
}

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
  translationLyrics?: string;
}

const IT_TO_EN_PHRASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bgrande è la tua fedeltà\b/gi, 'Great is Your faithfulness'],
  [/\bo dio mio padre\b/gi, 'O God my Father'],
  [/\bnon vi è ombra di mutamento in te\b/gi, 'There is no shadow of turning with You'],
  [/\bmattino dopo mattino nuove son le tue grazie\b/gi, 'Morning by morning new mercies I see'],
  [/\btutto ciò che mi occorre la tua mano provvede\b/gi, 'All I have needed Your hand has provided'],
  [/\blu[c]e del mondo\b/gi, 'Light of the world'],
  [/\bnel buio brillasti\b/gi, 'You stepped down into darkness'],
  [/\bapristi i miei occhi\b/gi, 'Opened my eyes let me see'],
  [/\beccomi qui per adorarti\b/gi, 'Here I am to worship'],
  [/\beccomi qui per prostrarmi\b/gi, 'Here I am to bow down'],
  [/\beccomi qui per dirti che sei il mio dio\b/gi, 'Here I am to say that You are my God'],
  [/\bsanto santo santo\b/gi, 'Holy holy holy'],
  [/\bsignore dio onnipotente\b/gi, 'Lord God Almighty'],
  [/\balleluia\b/gi, 'Hallelujah'],
  [/\bti lodiamo signore\b/gi, 'We praise You Lord'],
  [/\bti adoriamo\b/gi, 'We worship You'],
  [/\bgesù\b/gi, 'Jesus'],
  [/\bsignore\b/gi, 'Lord'],
  [/\bdio\b/gi, 'God'],
  [/\bpadre\b/gi, 'Father'],
  [/\bspirito santo\b/gi, 'Holy Spirit'],
  [/\bsanto\b/gi, 'Holy'],
  [/\bgrazia\b/gi, 'grace'],
  [/\bamore\b/gi, 'love'],
  [/\bpace\b/gi, 'peace'],
  [/\bsperanza\b/gi, 'hope'],
  [/\bfedeltà\b/gi, 'faithfulness'],
  [/\bluce\b/gi, 'light'],
  [/\bgloria\b/gi, 'glory'],
  [/\bcuore\b/gi, 'heart'],
  [/\bsempre\b/gi, 'forever'],
];

const EN_TO_IT_PHRASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bgreat is your faithfulness\b/gi, 'Grande è la Tua fedeltà'],
  [/\bgreat is thy faithfulness\b/gi, 'Grande è la Tua fedeltà'],
  [/\bmorning by morning new mercies i see\b/gi, 'Mattino dopo mattino nuove son le Tue grazie'],
  [/\bhere i am to worship\b/gi, 'Eccomi qui per adorarti'],
  [/\bhere i am to bow down\b/gi, 'Eccomi qui per prostrarmi'],
  [/\blight of the world\b/gi, 'Luce del mondo'],
  [/\bholy holy holy\b/gi, 'Santo santo santo'],
  [/\blord god almighty\b/gi, 'Signore Dio Onnipotente'],
  [/\bhallelujah\b/gi, 'Alleluia'],
  [/\bwe praise you lord\b/gi, 'Ti lodiamo Signore'],
  [/\bwe worship you\b/gi, 'Ti adoriamo'],
  [/\bjesus\b/gi, 'Gesù'],
  [/\blord\b/gi, 'Signore'],
  [/\bgod\b/gi, 'Dio'],
  [/\bfather\b/gi, 'Padre'],
  [/\bholy spirit\b/gi, 'Spirito Santo'],
  [/\bholy\b/gi, 'Santo'],
  [/\bgrace\b/gi, 'grazia'],
  [/\blove\b/gi, 'amore'],
  [/\bpeace\b/gi, 'pace'],
  [/\bhope\b/gi, 'speranza'],
  [/\bfaithfulness\b/gi, 'fedeltà'],
  [/\blight\b/gi, 'luce'],
  [/\bglory\b/gi, 'gloria'],
  [/\bheart\b/gi, 'cuore'],
  [/\bforever\b/gi, 'per sempre'],
];

export function translateWorshipText(text: string, targetLang: 'en' | 'it'): string {
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return '';
  const rules = targetLang === 'en' ? IT_TO_EN_PHRASES : EN_TO_IT_PHRASES;
  return normalized
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || /^-{3,}$/.test(trimmed)) return trimmed;
      let translated = trimmed;
      for (const [pattern, replacement] of rules) {
        translated = translated.replace(pattern, replacement);
      }
      return translated.charAt(0).toUpperCase() + translated.slice(1);
    })
    .join('\n');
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
  themeId?: string | null;
  backgroundVideoId?: string | null;
  backgroundVideoUrl?: string | null;
  layout?: SlideLayoutConfig;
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
  themeId?: string | null;
  backgroundVideoId?: string | null;
  backgroundVideoUrl?: string | null;
  layout?: SlideLayoutConfig;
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
  secondaryText?: string;
  sectionId?: string;
  sectionLabel?: string;
  sectionType?: SongSectionType;
  slideNumber?: number;
  totalSlides?: number;
  imageUrl?: string;
  imageFit?: ImageFitMode;
  videoUrl?: string;
  pdfUrl?: string;
  pdfPage?: number;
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
    const secondaryChunks = section.translationLyrics
      ? splitTextIntoSlideChunks(section.translationLyrics, layout)
      : [];
    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
      const secondaryText = secondaryChunks[chunkIndex];
      slides.push({
        id: `${section.id}_${seqIndex}_${chunkIndex}`,
        text: chunks[chunkIndex]!,
        ...(secondaryText ? { secondaryText } : {}),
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
  secondaryBody?: string,
): Slide[] {
  const chunks = splitTextIntoSlideChunks(body, layout);
  const secondaryChunks = secondaryBody ? splitTextIntoSlideChunks(secondaryBody, layout) : [];
  return chunks.map((text, idx) => {
    const secondaryText = secondaryChunks[idx];
    return {
      id: `custom_${idx}`,
      text,
      ...(secondaryText ? { secondaryText } : {}),
      sectionLabel: label,
      slideNumber: idx + 1,
      totalSlides: chunks.length,
    };
  });
}

/* ── RF-06: Themes & output-specific styling ──────────────────────────────── */

export const THEME_FONT_FAMILIES = [
  'sans',
  'humanist',
  'geometric',
  'serif',
  'editorial',
  'slab',
  'display',
  'condensed',
  'rounded',
  'mono',
] as const;
export type ThemeFontFamily = (typeof THEME_FONT_FAMILIES)[number];

export const THEME_BACKGROUND_TYPES = ['solid', 'gradient', 'image', 'video'] as const;
export type ThemeBackgroundType = (typeof THEME_BACKGROUND_TYPES)[number];

export const IMAGE_FIT_MODES = ['contain', 'cover', 'fill'] as const;
export type ImageFitMode = (typeof IMAGE_FIT_MODES)[number];

export const THEME_FONT_WEIGHTS = ['normal', 'semibold', 'bold'] as const;
export type ThemeFontWeight = (typeof THEME_FONT_WEIGHTS)[number];

export const THEME_LETTER_SPACINGS = ['tight', 'normal', 'wide'] as const;
export type ThemeLetterSpacing = (typeof THEME_LETTER_SPACINGS)[number];

export const THEME_VERTICAL_ALIGNS = ['top', 'center', 'bottom'] as const;
export type ThemeVerticalAlign = (typeof THEME_VERTICAL_ALIGNS)[number];

export const THEME_FADE_DURATIONS_MS = [0, 300, 600, 1000] as const;

export function isThemeFontFamily(value: unknown): value is ThemeFontFamily {
  return typeof value === 'string' && (THEME_FONT_FAMILIES as readonly string[]).includes(value);
}

export function isThemeBackgroundType(value: unknown): value is ThemeBackgroundType {
  return typeof value === 'string' && (THEME_BACKGROUND_TYPES as readonly string[]).includes(value);
}

export function isImageFitMode(value: unknown): value is ImageFitMode {
  return typeof value === 'string' && (IMAGE_FIT_MODES as readonly string[]).includes(value);
}

export function isThemeFontWeight(value: unknown): value is ThemeFontWeight {
  return typeof value === 'string' && (THEME_FONT_WEIGHTS as readonly string[]).includes(value);
}

export function isThemeLetterSpacing(value: unknown): value is ThemeLetterSpacing {
  return (
    typeof value === 'string' && (THEME_LETTER_SPACINGS as readonly string[]).includes(value)
  );
}

export function isThemeVerticalAlign(value: unknown): value is ThemeVerticalAlign {
  return (
    typeof value === 'string' && (THEME_VERTICAL_ALIGNS as readonly string[]).includes(value)
  );
}

export function isVideoMimeType(mimeType: string | null | undefined): boolean {
  return typeof mimeType === 'string' && mimeType.toLowerCase().startsWith('video/');
}

export function isPdfMimeType(mimeType: string | null | undefined): boolean {
  return typeof mimeType === 'string' && mimeType.toLowerCase() === 'application/pdf';
}

const PRESENTATION_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
  'application/vnd.oasis.opendocument.presentation',
]);

export function isPresentationMimeType(mimeType: string | null | undefined): boolean {
  return typeof mimeType === 'string' && PRESENTATION_MIME_TYPES.has(mimeType.toLowerCase());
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
  fontWeight?: ThemeFontWeight;
  fontItalic?: boolean;
  letterSpacing?: ThemeLetterSpacing;
  verticalAlign?: ThemeVerticalAlign;
  fadeDurationMs?: number;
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
  fontWeight: 'semibold',
  fontItalic: false,
  letterSpacing: 'normal',
  verticalAlign: 'center',
  fadeDurationMs: 600,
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
  fontWeight: 'semibold',
  fontItalic: false,
  letterSpacing: 'normal',
  verticalAlign: 'center',
  fadeDurationMs: 300,
};

export interface ThemePresetDefinition {
  id: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  mainStyle: ThemeOutputStyle;
  stageStyle: ThemeOutputStyle;
}

export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  {
    id: 'midnight_sky',
    name: { it: 'Notte Stellata', en: 'Midnight Sky' },
    description: {
      it: 'Sfumatura blu notte profonda con testo bianco nitido e dissolvenza morbida.',
      en: 'Deep midnight blue gradient with crisp white lyrics and smooth fade.',
    },
    mainStyle: {
      ...DEFAULT_MAIN_THEME_STYLE,
      backgroundType: 'gradient',
      backgroundColor: '#020617',
      backgroundGradientEnd: '#1e3a8a',
      textColor: '#ffffff',
      accentColor: '#38bdf8',
      fontFamily: 'sans',
      fontWeight: 'semibold',
      fadeDurationMs: 600,
    },
    stageStyle: { ...DEFAULT_STAGE_THEME_STYLE },
  },
  {
    id: 'sunday_gold',
    name: { it: 'Oro Liturgico', en: 'Liturgical Gold' },
    description: {
      it: 'Toni caldi antracite e ambra dorata con carattere serif editoriale.',
      en: 'Warm charcoal and golden amber tones with editorial serif typography.',
    },
    mainStyle: {
      ...DEFAULT_MAIN_THEME_STYLE,
      backgroundType: 'gradient',
      backgroundColor: '#1c1917',
      backgroundGradientEnd: '#451a03',
      textColor: '#fef3c7',
      accentColor: '#fbbf24',
      fontFamily: 'editorial',
      fontWeight: 'semibold',
      lineHeight: 1.25,
      fadeDurationMs: 600,
    },
    stageStyle: {
      ...DEFAULT_STAGE_THEME_STYLE,
      accentColor: '#fbbf24',
    },
  },
  {
    id: 'emerald_forest',
    name: { it: 'Smeraldo Bosco', en: 'Emerald Forest' },
    description: {
      it: 'Sfumatura verde bosco profondo con font umanista ad alta leggibilità.',
      en: 'Deep forest emerald gradient with highly readable humanist type.',
    },
    mainStyle: {
      ...DEFAULT_MAIN_THEME_STYLE,
      backgroundType: 'gradient',
      backgroundColor: '#022c22',
      backgroundGradientEnd: '#064e3b',
      textColor: '#ecfdf5',
      accentColor: '#34d399',
      fontFamily: 'humanist',
      fontWeight: 'semibold',
      fadeDurationMs: 600,
    },
    stageStyle: {
      ...DEFAULT_STAGE_THEME_STYLE,
      accentColor: '#34d399',
    },
  },
  {
    id: 'acoustic_amber',
    name: { it: 'Ambra Acustico', en: 'Acoustic Amber' },
    description: {
      it: 'Atmosfera intima terracotta e bronzo con font slab serif e dissolvenza lenta.',
      en: 'Intimate terracotta and bronze atmosphere with slab serif type and slow fade.',
    },
    mainStyle: {
      ...DEFAULT_MAIN_THEME_STYLE,
      backgroundType: 'gradient',
      backgroundColor: '#27120b',
      backgroundGradientEnd: '#7c2d12',
      textColor: '#ffedd5',
      accentColor: '#fb923c',
      fontFamily: 'slab',
      fontWeight: 'semibold',
      fadeDurationMs: 1000,
    },
    stageStyle: {
      ...DEFAULT_STAGE_THEME_STYLE,
      accentColor: '#fb923c',
    },
  },
  {
    id: 'royal_velvet',
    name: { it: 'Velluto Imperiale', en: 'Royal Velvet' },
    description: {
      it: 'Viola intenso e indaco con carattere geometrico moderno.',
      en: 'Deep purple and indigo gradient paired with geometric sans typography.',
    },
    mainStyle: {
      ...DEFAULT_MAIN_THEME_STYLE,
      backgroundType: 'gradient',
      backgroundColor: '#1e1b4b',
      backgroundGradientEnd: '#4c1d95',
      textColor: '#f5f3ff',
      accentColor: '#c084fc',
      fontFamily: 'geometric',
      fontWeight: 'bold',
      letterSpacing: 'wide',
      fadeDurationMs: 600,
    },
    stageStyle: {
      ...DEFAULT_STAGE_THEME_STYLE,
      accentColor: '#c084fc',
    },
  },
  {
    id: 'high_contrast_arena',
    name: { it: 'Sala Grande Alto Contrasto', en: 'High-Contrast Arena' },
    description: {
      it: 'Nero assoluto e testo bianco condensato ad alto impatto per grandi distanze.',
      en: 'Pure black with bold condensed typography for maximum legibility at long distances.',
    },
    mainStyle: {
      ...DEFAULT_MAIN_THEME_STYLE,
      backgroundType: 'solid',
      backgroundColor: '#000000',
      backgroundGradientEnd: '#000000',
      textColor: '#ffffff',
      accentColor: '#facc15',
      fontFamily: 'condensed',
      fontWeight: 'bold',
      fontSizeScale: 1.15,
      letterSpacing: 'wide',
      fadeDurationMs: 300,
    },
    stageStyle: {
      ...DEFAULT_STAGE_THEME_STYLE,
      backgroundColor: '#000000',
      accentColor: '#facc15',
      fontSizeScale: 1.1,
    },
  },
  {
    id: 'cinema_lower_third',
    name: { it: 'Cinema Sottotitoli (In basso)', en: 'Cinema Lower-Third' },
    description: {
      it: 'Testo posizionato nel terzo inferiore, ideale per streaming OBS e sfondi video.',
      en: 'Lyrics anchored in the lower third, ideal for OBS streaming and video backdrops.',
    },
    mainStyle: {
      ...DEFAULT_MAIN_THEME_STYLE,
      backgroundType: 'gradient',
      backgroundColor: '#090d16',
      backgroundGradientEnd: '#1e293b',
      overlayOpacity: 0.35,
      textColor: '#ffffff',
      accentColor: '#38bdf8',
      fontFamily: 'geometric',
      fontWeight: 'bold',
      fontSizeScale: 0.9,
      paddingPercent: 5,
      verticalAlign: 'bottom',
      textShadow: true,
      fadeDurationMs: 600,
    },
    stageStyle: { ...DEFAULT_STAGE_THEME_STYLE },
  },
  {
    id: 'daylight_conference',
    name: { it: 'Luce Diurna / Conferenza', en: 'Daylight Conference' },
    description: {
      it: 'Sfondo avorio chiaro ad alta luminosità per sale molto illuminate con testo ardesia scuro.',
      en: 'Bright ivory background with deep slate text for well-lit rooms and conferences.',
    },
    mainStyle: {
      ...DEFAULT_MAIN_THEME_STYLE,
      backgroundType: 'gradient',
      backgroundColor: '#f8fafc',
      backgroundGradientEnd: '#e2e8f0',
      textColor: '#0f172a',
      accentColor: '#0284c7',
      fontFamily: 'serif',
      fontWeight: 'semibold',
      textShadow: false,
      fadeDurationMs: 600,
    },
    stageStyle: { ...DEFAULT_STAGE_THEME_STYLE },
  },
];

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

/* ── RF-08: Media / Image & Video library ─────────────────────────────────── */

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

/* ── RF-03 & RF-11: Schedules, media items, video playback & presentations ─ */

export const SCHEDULE_ITEM_KINDS = [
  'song',
  'custom_text',
  'bible',
  'image',
  'video',
  'presentation',
  'countdown',
] as const;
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

export const COUNTDOWN_POSITIONS = [
  'top-right',
  'top-left',
  'bottom-right',
  'bottom-left',
  'center',
] as const;
export type CountdownPosition = (typeof COUNTDOWN_POSITIONS)[number];

export const COUNTDOWN_SIZES = ['sm', 'md', 'lg', 'xl'] as const;
export type CountdownSize = (typeof COUNTDOWN_SIZES)[number];

export const COUNTDOWN_FORMATS = ['mm_ss', 'hh_mm_ss', 'minutes_only'] as const;
export type CountdownFormat = (typeof COUNTDOWN_FORMATS)[number];

export const COUNTDOWN_STYLES = ['card', 'minimal', 'pill', 'banner'] as const;
export type CountdownStyle = (typeof COUNTDOWN_STYLES)[number];

export interface ScheduleCountdownConfig {
  durationSeconds: number;
  label: string;
  showOnMain: boolean;
  showOnStage: boolean;
  position?: CountdownPosition;
  size?: CountdownSize;
  format?: CountdownFormat;
  style?: CountdownStyle;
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
  customSecondaryBody?: string;
  layout: SlideLayoutConfig;
  themeId?: string | null;
  mediaId?: string | null;
  mediaUrl?: string | null;
  imageFit?: ImageFitMode;
  backgroundVideoId?: string | null;
  backgroundVideoUrl?: string | null;
  pageCount?: number;
  countdownConfig?: ScheduleCountdownConfig;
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
        ...(item.customSecondaryBody ? { secondaryText: item.customSecondaryBody } : {}),
        sectionLabel: item.title,
        slideNumber: 1,
        totalSlides: 1,
        imageUrl: item.mediaUrl,
        imageFit: item.imageFit ?? 'contain',
      },
    ];
  }
  if (item.kind === 'video' && item.mediaUrl) {
    return [
      {
        id: `video_${item.id}`,
        text: item.customBody || item.title,
        ...(item.customSecondaryBody ? { secondaryText: item.customSecondaryBody } : {}),
        sectionLabel: item.title,
        slideNumber: 1,
        totalSlides: 1,
        videoUrl: item.mediaUrl,
        imageFit: item.imageFit ?? 'contain',
      },
    ];
  }
  if (item.kind === 'presentation' && item.mediaUrl) {
    const pages = Math.max(1, Math.min(200, Math.floor(item.pageCount || 1)));
    const slides: Slide[] = [];
    for (let p = 1; p <= pages; p += 1) {
      slides.push({
        id: `pdf_${item.id}_${p}`,
        text: `${item.title} — #${p}`,
        sectionLabel: `${item.title} (${p}/${pages})`,
        slideNumber: p,
        totalSlides: pages,
        pdfUrl: item.mediaUrl,
        pdfPage: p,
      });
    }
    return slides;
  }
  if (item.kind === 'song' && item.songSnapshot) {
    return generateSongSlides(item.songSnapshot.sections, item.songSnapshot.order, item.layout);
  }
  if (item.kind === 'countdown') {
    const duration = Math.max(10, Math.min(7200, Math.floor(item.countdownConfig?.durationSeconds ?? 300)));
    const mins = Math.floor(duration / 60);
    const secs = duration % 60;
    const formattedClock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const label = item.countdownConfig?.label?.trim() || '';
    return [
      {
        id: `countdown_${item.id}`,
        text: label ? `${label}\n${formattedClock}` : formattedClock,
        sectionLabel: label,
        slideNumber: 1,
        totalSlides: 1,
      },
    ];
  }
  return generateCustomSlides(
    item.customBody,
    item.title,
    item.layout,
    item.customSecondaryBody,
  );
}

export function countdownToScheduleItem(input: {
  durationSeconds: number;
  label?: string;
  showOnMain?: boolean;
  showOnStage?: boolean;
  position?: CountdownPosition;
  size?: CountdownSize;
  format?: CountdownFormat;
  style?: CountdownStyle;
}): ScheduleItem {
  const durationSeconds = Math.max(10, Math.min(7200, Math.floor(input.durationSeconds || 300)));
  const label = (input.label ?? '').trim().slice(0, 120);
  const mins = Math.floor(durationSeconds / 60);
  const secs = durationSeconds % 60;
  const formattedClock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return {
    id: `sched_countdown_${Date.now()}`,
    kind: 'countdown',
    title: label || formattedClock,
    subtitle: label ? formattedClock : '',
    notes: '',
    songId: null,
    songSnapshot: null,
    customBody: formattedClock,
    layout: { ...DEFAULT_SLIDE_LAYOUT },
    countdownConfig: {
      durationSeconds,
      label,
      showOnMain: input.showOnMain ?? true,
      showOnStage: input.showOnStage ?? true,
      position: input.position ?? 'top-right',
      size: input.size ?? 'md',
      format: input.format ?? 'mm_ss',
      style: input.style ?? 'card',
    },
  };
}

export function songToScheduleItem(
  song: Song,
  options: { itemId?: string } = {},
): ScheduleItem {
  const sections = song.sections.map((section) => ({ ...section }));
  const order =
    song.defaultOrder.length > 0 ? [...song.defaultOrder] : sections.map((s) => s.id);
  return {
    id: options.itemId ?? `song_${song.id}`,
    kind: 'song',
    title: song.title,
    subtitle: [song.author, song.musicalKey].filter(Boolean).join(' · '),
    notes: song.notes,
    songId: song.id,
    songSnapshot: {
      author: song.author,
      language: song.language,
      musicalKey: song.musicalKey,
      sections,
      order,
    },
    customBody: '',
    layout: song.layout ? { ...DEFAULT_SLIDE_LAYOUT, ...song.layout } : { ...DEFAULT_SLIDE_LAYOUT },
    themeId: song.themeId ?? null,
    backgroundVideoId: song.backgroundVideoId ?? null,
    backgroundVideoUrl: song.backgroundVideoUrl ?? null,
  };
}

export function biblePassageToScheduleItem(
  passage: BiblePassageResult,
  options: {
    versesPerSlide?: number;
    showVerseNumbers?: boolean;
    itemId?: string;
    secondaryPassage?: BiblePassageResult | null;
    secondaryPassages?: BiblePassageResult[];
  } = {},
): ScheduleItem {
  const perSlide = Math.max(1, Math.min(6, Math.floor(options.versesPerSlide ?? 2)));
  const showNumbers = options.showVerseNumbers ?? true;
  const secondaryList = (
    options.secondaryPassages && options.secondaryPassages.length > 0
      ? options.secondaryPassages
      : options.secondaryPassage
        ? [options.secondaryPassage]
        : []
  ).filter((p): p is BiblePassageResult => Boolean(p && p.translationId !== passage.translationId));

  const groups: string[] = [];
  const secondaryGroups: string[] = [];
  const secondaryMaps = secondaryList.map((sec) => {
    const map = new Map<number, string>();
    for (const v of sec.verses) {
      map.set(v.verse, v.text);
    }
    return { code: sec.translationCode, name: sec.translationName, map };
  });

  for (let i = 0; i < passage.verses.length; i += perSlide) {
    const slice = passage.verses.slice(i, i + perSlide);
    const block = slice
      .map((v) => (showNumbers ? `${v.verse} ${v.text}` : v.text))
      .join('\n');
    if (block) groups.push(block);

    if (secondaryMaps.length > 0) {
      const blocksForSlide = secondaryMaps
        .map((sec) => {
          const textLines = slice
            .map((v) => {
              const secText = sec.map.get(v.verse);
              if (!secText) return '';
              return showNumbers ? `${v.verse} ${secText}` : secText;
            })
            .filter(Boolean)
            .join('\n');
          if (!textLines) return '';
          return secondaryMaps.length > 1 ? `[${sec.code}] ${textLines}` : textLines;
        })
        .filter(Boolean);
      secondaryGroups.push(blocksForSlide.join('\n'));
    }
  }

  const hasSecondary = secondaryGroups.some((g) => g.length > 0);
  const subtitleCode =
    hasSecondary && secondaryMaps.length > 0
      ? [passage.translationCode, ...secondaryMaps.map((s) => s.code)].join(' + ')
      : passage.translationCode;

  return {
    id: options.itemId ?? `bible_${passage.bookId}_${passage.chapter}_${passage.startVerse}`,
    kind: 'bible',
    title: passage.reference,
    subtitle: `${passage.reference} (${subtitleCode})`,
    notes:
      hasSecondary && secondaryMaps.length > 0
        ? [passage.translationName, ...secondaryMaps.map((s) => s.name)].join(' / ')
        : passage.translationName,
    songId: null,
    songSnapshot: null,
    customBody: groups.join('\n---\n'),
    ...(hasSecondary ? { customSecondaryBody: secondaryGroups.join('\n---\n') } : {}),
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
  options: { itemId?: string; pageCount?: number } = {},
): ScheduleItem {
  if (isVideoMimeType(asset.mimeType)) {
    return {
      id: options.itemId ?? `vid_${asset.id}`,
      kind: 'video',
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
  if (isPresentationMimeType(asset.mimeType)) {
    const detectedPages = asset.width > 0 ? asset.width : 1;
    const pageCount = Math.max(
      1,
      Math.min(200, Math.floor(options.pageCount ?? detectedPages)),
    );
    return {
      id: options.itemId ?? `pdf_${asset.id}`,
      kind: 'presentation',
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
      pageCount,
    };
  }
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

/* ── RF-04, RF-05, RF-10 & RF-11: Live state, video playback, countdown & OBS ─ */

export const LIVE_OUTPUT_MODES = ['normal', 'black', 'clear', 'logo'] as const;
export type LiveOutputMode = (typeof LIVE_OUTPUT_MODES)[number];

export function isLiveOutputMode(value: unknown): value is LiveOutputMode {
  return typeof value === 'string' && (LIVE_OUTPUT_MODES as readonly string[]).includes(value);
}

export const VIDEO_CONTROL_ACTIONS = [
  'play',
  'pause',
  'restart',
  'toggle_mute',
  'toggle_loop',
] as const;
export type VideoControlAction = (typeof VIDEO_CONTROL_ACTIONS)[number];

export function isVideoControlAction(value: unknown): value is VideoControlAction {
  return typeof value === 'string' && (VIDEO_CONTROL_ACTIONS as readonly string[]).includes(value);
}

export interface LiveVideoPlaybackState {
  playing: boolean;
  muted: boolean;
  loop: boolean;
  commandSeq: number;
  lastAction: VideoControlAction | 'init';
}

export type CountdownCommandAction = 'start' | 'pause' | 'resume' | 'reset' | 'stop';

export interface LiveCountdownState {
  active: boolean;
  running: boolean;
  label: string;
  targetIso: string | null;
  remainingSeconds: number;
  durationSeconds: number;
  showOnMain: boolean;
  showOnStage: boolean;
  position?: CountdownPosition;
  size?: CountdownSize;
  format?: CountdownFormat;
  style?: CountdownStyle;
}

export interface LiveAnnouncementState {
  active: boolean;
  text: string;
  style: 'banner' | 'ticker';
  position: 'bottom' | 'top';
}

/* ── RF-12: Intelligent slide automation & speech-to-slide matching ───────── */

export const AUTOMATION_MODES = ['off', 'assist', 'auto'] as const;
export type AutomationMode = (typeof AUTOMATION_MODES)[number];

export function isAutomationMode(value: unknown): value is AutomationMode {
  return typeof value === 'string' && (AUTOMATION_MODES as readonly string[]).includes(value);
}

export const STT_PROVIDERS = [
  'browser_speech',
  'local_whisper',
  'gemini_live',
  'manual_feed',
] as const;
export type SttProviderId = (typeof STT_PROVIDERS)[number];

export function isSttProviderId(value: unknown): value is SttProviderId {
  return typeof value === 'string' && (STT_PROVIDERS as readonly string[]).includes(value);
}

export interface LiveAutomationState {
  mode: AutomationMode;
  provider: SttProviderId;
  language: string;
  confidenceThreshold: number;
  allowSectionJumps: boolean;
  lastTranscript: string;
  matchedSlideIndex: number | null;
  matchedSectionLabel: string | null;
  confidence: number;
  predictedNextSlideIndex: number | null;
  predictedNextSectionLabel: string | null;
  autoAdvanced: boolean;
  autoAdvanceCount: number;
  updatedAt: string | null;
}

export const DEFAULT_LIVE_AUTOMATION_STATE: LiveAutomationState = {
  mode: 'off',
  provider: 'browser_speech',
  language: 'it-IT',
  confidenceThreshold: 0.6,
  allowSectionJumps: true,
  lastTranscript: '',
  matchedSlideIndex: null,
  matchedSectionLabel: null,
  confidence: 0,
  predictedNextSlideIndex: null,
  predictedNextSectionLabel: null,
  autoAdvanced: false,
  autoAdvanceCount: 0,
  updatedAt: null,
};

export interface TranscriptSlideMatchResult {
  matchedSlideIndex: number | null;
  matchedSectionLabel: string | null;
  confidence: number;
  predictedNextSlideIndex: number | null;
  predictedNextSectionLabel: string | null;
}

function normalizeLyricTokens(input: string): string[] {
  const cleaned = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return cleaned
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);
}

function buildBigrams(tokens: string[]): Set<string> {
  const set = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i += 1) {
    set.add(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return set;
}

function buildCharTrigrams(tokens: string[]): Set<string> {
  const joined = tokens.join(' ');
  const set = new Set<string>();
  for (let i = 0; i <= joined.length - 3; i += 1) {
    set.add(joined.slice(i, i + 3));
  }
  return set;
}

export function matchTranscriptToSlides(
  transcript: string,
  slides: Slide[],
  currentSlideIndex: number,
  options: { allowSectionJumps?: boolean } = {},
): TranscriptSlideMatchResult {
  const allowSectionJumps = options.allowSectionJumps ?? true;
  const queryTokens = normalizeLyricTokens(transcript);
  if (queryTokens.length === 0 || slides.length === 0) {
    return {
      matchedSlideIndex: null,
      matchedSectionLabel: null,
      confidence: 0,
      predictedNextSlideIndex: null,
      predictedNextSectionLabel: null,
    };
  }

  const queryTokenSet = new Set(queryTokens);
  const queryBigrams = buildBigrams(queryTokens);
  const queryTrigrams = buildCharTrigrams(queryTokens);

  let bestIndex: number | null = null;
  let bestScore = 0;

  for (let idx = 0; idx < slides.length; idx += 1) {
    if (!allowSectionJumps && idx !== currentSlideIndex && idx !== currentSlideIndex + 1) {
      continue;
    }
    const slide = slides[idx];
    if (!slide || !slide.text) continue;
    const slideTokens = normalizeLyricTokens(slide.text);
    if (slideTokens.length === 0) continue;

    const slideTokenSet = new Set(slideTokens);
    let tokenMatches = 0;
    for (const tok of queryTokenSet) {
      if (slideTokenSet.has(tok)) {
        tokenMatches += 1;
      }
    }

    const queryCoverage = tokenMatches / queryTokenSet.size;
    const slideCoverage = tokenMatches / slideTokenSet.size;

    let bigramScore = 0;
    if (queryBigrams.size > 0 && slideTokens.length > 1) {
      const slideBigrams = buildBigrams(slideTokens);
      let bgMatches = 0;
      for (const bg of queryBigrams) {
        if (slideBigrams.has(bg)) bgMatches += 1;
      }
      bigramScore = bgMatches / queryBigrams.size;
    }

    let trigramScore = 0;
    if (queryTrigrams.size > 0) {
      const slideTrigrams = buildCharTrigrams(slideTokens);
      let triMatches = 0;
      for (const tri of queryTrigrams) {
        if (slideTrigrams.has(tri)) triMatches += 1;
      }
      const unionSize = queryTrigrams.size + slideTrigrams.size - triMatches;
      trigramScore = unionSize > 0 ? triMatches / unionSize : 0;
    }

    // Weighted lexical similarity
    let score =
      queryCoverage * 0.45 + slideCoverage * 0.25 + bigramScore * 0.2 + trigramScore * 0.1;

    // Contextual prior: reward natural progression to next slide or staying on current slide
    if (tokenMatches > 0 || trigramScore > 0.25) {
      if (idx === currentSlideIndex + 1) {
        score += 0.08;
      } else if (idx === currentSlideIndex) {
        score += 0.04;
      }
    }

    const clampedScore = Math.min(1, Number(score.toFixed(3)));
    if (clampedScore > bestScore) {
      bestScore = clampedScore;
      bestIndex = idx;
    }
  }

  if (bestIndex === null || bestScore < 0.18) {
    return {
      matchedSlideIndex: null,
      matchedSectionLabel: null,
      confidence: 0,
      predictedNextSlideIndex: null,
      predictedNextSectionLabel: null,
    };
  }

  const matchedSlide = slides[bestIndex] ?? null;
  let predictedNextSlideIndex: number | null = null;
  if (bestIndex + 1 < slides.length) {
    predictedNextSlideIndex = bestIndex + 1;
  } else {
    // At end of song, predict probable chorus reprise if a chorus slide exists
    const chorusIdx = slides.findIndex((s) =>
      /ritornello|chorus|coro|refrain/i.test(s.sectionLabel ?? ''),
    );
    if (chorusIdx >= 0 && chorusIdx !== bestIndex) {
      predictedNextSlideIndex = chorusIdx;
    }
  }
  const predictedSlide =
    predictedNextSlideIndex !== null ? (slides[predictedNextSlideIndex] ?? null) : null;

  return {
    matchedSlideIndex: bestIndex,
    matchedSectionLabel: matchedSlide?.sectionLabel ?? null,
    confidence: bestScore,
    predictedNextSlideIndex,
    predictedNextSectionLabel: predictedSlide?.sectionLabel ?? null,
  };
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
  backgroundVideoUrl?: string | null;
  videoPlayback?: LiveVideoPlaybackState | null;
  countdown?: LiveCountdownState | null;
  announcement?: LiveAnnouncementState | null;
  automation?: LiveAutomationState | null;
  showSubtitles?: boolean;
  outputMode: LiveOutputMode;
  logoTitle: string;
  logoImageUrl?: string | null;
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
  | 'set_background_video'
  | 'set_logo_image'
  | 'control_video'
  | 'set_countdown'
  | 'set_announcement'
  | 'set_automation'
  | 'ingest_transcript'
  | 'set_subtitles'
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
  backgroundVideoUrl?: string | null;
  logoImageUrl?: string | null;
  videoControl?: VideoControlAction;
  countdown?: {
    command?: CountdownCommandAction;
    label?: string;
    durationSeconds?: number;
    showOnMain?: boolean;
    showOnStage?: boolean;
    position?: CountdownPosition;
    size?: CountdownSize;
    format?: CountdownFormat;
    style?: CountdownStyle;
  };
  announcement?: {
    active?: boolean;
    text?: string;
    style?: 'banner' | 'ticker';
    position?: 'bottom' | 'top';
  } | null;
  automation?: {
    mode?: AutomationMode;
    provider?: SttProviderId;
    language?: string;
    confidenceThreshold?: number;
    allowSectionJumps?: boolean;
  };
  transcript?:
    | {
        text: string;
        final?: boolean;
        provider?: SttProviderId;
      }
    | string;
  showSubtitles?: boolean;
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
  readonly id?: SttProviderId;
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
