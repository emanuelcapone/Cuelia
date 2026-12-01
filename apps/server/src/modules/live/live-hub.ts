import {
  COUNTDOWN_FORMATS,
  COUNTDOWN_POSITIONS,
  COUNTDOWN_SIZES,
  COUNTDOWN_STYLES,
  DEFAULT_LIVE_AUTOMATION_STATE,
  DEFAULT_SLIDE_LAYOUT,
  generateScheduleItemSlides,
  isAutomationMode,
  isImageFitMode,
  isLiveOutputMode,
  isOutputProfile,
  isScheduleItemKind,
  isSttProviderId,
  isVideoControlAction,
  matchTranscriptToSlides,
  type ConnectedDisplay,
  type CountdownFormat,
  type CountdownPosition,
  type CountdownSize,
  type CountdownStyle,
  type LiveAnnouncementState,
  type LiveAutomationState,
  type LiveCommandPayload,
  type LiveCountdownState,
  type LiveStateSnapshot,
  type OutputProfile,
  type PresentationTheme,
  type ScheduleItem,
  type SlideLayoutConfig,
} from '../../../../../packages/contracts/src/index.js';

interface DisplayRecord extends ConnectedDisplay {
  socketId: string;
}

const VALID_ALIGN = new Set(['left', 'center', 'right']);
const VALID_FONTS = new Set(['sm', 'md', 'lg', 'xl']);

function sanitizeString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code === 9 || code === 10 || (code >= 32 && code !== 127)) {
      out += value[i];
    }
  }
  return out.trim().slice(0, maxLength);
}

function sanitizeLayout(raw: unknown): SlideLayoutConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SLIDE_LAYOUT };
  const obj = raw as Record<string, unknown>;
  const maxLines =
    typeof obj.maxLinesPerSlide === 'number' && Number.isFinite(obj.maxLinesPerSlide)
      ? Math.max(1, Math.min(12, Math.floor(obj.maxLinesPerSlide)))
      : DEFAULT_SLIDE_LAYOUT.maxLinesPerSlide;

  return {
    maxLinesPerSlide: maxLines,
    splitOnBlankLine:
      typeof obj.splitOnBlankLine === 'boolean'
        ? obj.splitOnBlankLine
        : DEFAULT_SLIDE_LAYOUT.splitOnBlankLine,
    showSectionLabel:
      typeof obj.showSectionLabel === 'boolean'
        ? obj.showSectionLabel
        : DEFAULT_SLIDE_LAYOUT.showSectionLabel,
    textAlign:
      typeof obj.textAlign === 'string' && VALID_ALIGN.has(obj.textAlign)
        ? (obj.textAlign as SlideLayoutConfig['textAlign'])
        : DEFAULT_SLIDE_LAYOUT.textAlign,
    fontSize:
      typeof obj.fontSize === 'string' && VALID_FONTS.has(obj.fontSize)
        ? (obj.fontSize as SlideLayoutConfig['fontSize'])
        : DEFAULT_SLIDE_LAYOUT.fontSize,
    uppercase:
      typeof obj.uppercase === 'boolean' ? obj.uppercase : DEFAULT_SLIDE_LAYOUT.uppercase,
  };
}

function sanitizeLocalMediaUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/api/v1/media/')) return null;
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return null;
    if (!/^\/api\/v1\/media\/[^/]+\/file$/.test(parsed.pathname)) return null;
    if (!parsed.searchParams.get('workspaceId')) return null;
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

function pickEnum<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  return typeof raw === 'string' && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

function sanitizeCountdownAppearance(raw: Record<string, unknown>) {
  return {
    position: pickEnum<CountdownPosition>(raw.position, COUNTDOWN_POSITIONS, 'top-right'),
    size: pickEnum<CountdownSize>(raw.size, COUNTDOWN_SIZES, 'md'),
    format: pickEnum<CountdownFormat>(raw.format, COUNTDOWN_FORMATS, 'mm_ss'),
    style: pickEnum<CountdownStyle>(raw.style, COUNTDOWN_STYLES, 'card'),
  };
}

export function sanitizeScheduleItem(raw: unknown): ScheduleItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const kind = isScheduleItemKind(obj.kind) ? obj.kind : 'custom_text';
  const title = sanitizeString(obj.title, 160);
  if (!title) return null;

  const id = sanitizeString(obj.id, 64) || 'live_item';
  const subtitle = sanitizeString(obj.subtitle, 160);
  const notes = sanitizeString(obj.notes, 1000);
  const layout = sanitizeLayout(obj.layout);

  const themeId =
    typeof obj.themeId === 'string' && obj.themeId.trim().length > 0
      ? sanitizeString(obj.themeId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || null
      : null;

  const rawBgVideoId =
    typeof obj.backgroundVideoId === 'string' && obj.backgroundVideoId.trim().length > 0
      ? sanitizeString(obj.backgroundVideoId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || null
      : null;
  const rawBgVideoUrl =
    typeof obj.backgroundVideoUrl === 'string' ? obj.backgroundVideoUrl.trim() : '';
  const safeBgVideoUrl =
    /^\/api\/v1\/media\/[a-zA-Z0-9_-]+\/file\?workspaceId=[a-zA-Z0-9_-]+$/.test(rawBgVideoUrl)
      ? rawBgVideoUrl
      : null;

  if (kind === 'song' && obj.songSnapshot && typeof obj.songSnapshot === 'object') {
    const snap = obj.songSnapshot as Record<string, unknown>;
    const rawSections = Array.isArray(snap.sections) ? snap.sections : [];
    const sections = rawSections
      .slice(0, 60)
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s, idx) => {
        const translationLyrics = sanitizeString(s.translationLyrics, 8000);
        return {
          id: sanitizeString(s.id, 48) || `sec_${idx + 1}`,
          type:
            typeof s.type === 'string' &&
            ['verse', 'chorus', 'pre_chorus', 'bridge', 'intro', 'outro', 'tag'].includes(s.type)
              ? (s.type as 'verse' | 'chorus' | 'pre_chorus' | 'bridge' | 'intro' | 'outro' | 'tag')
              : 'verse',
          label: sanitizeString(s.label, 60) || `Sezione ${idx + 1}`,
          lyrics: sanitizeString(s.lyrics, 8000),
          ...(translationLyrics ? { translationLyrics } : {}),
        };
      })
      .filter((s) => s.lyrics.length > 0);

    const validIds = new Set(sections.map((s) => s.id));
    const rawOrder = Array.isArray(snap.order) ? snap.order : [];
    const filteredOrder = rawOrder
      .filter((secId): secId is string => typeof secId === 'string' && validIds.has(secId))
      .slice(0, 120);

    return {
      id,
      kind,
      title,
      subtitle,
      notes,
      songId: typeof obj.songId === 'string' ? sanitizeString(obj.songId, 64) : null,
      songSnapshot: {
        author: sanitizeString(snap.author, 160),
        language: sanitizeString(snap.language, 16) || 'it',
        musicalKey: sanitizeString(snap.musicalKey, 24),
        sections,
        order: filteredOrder.length > 0 ? filteredOrder : sections.map((s) => s.id),
      },
      customBody: '',
      layout,
      themeId,
      backgroundVideoId: rawBgVideoId,
      backgroundVideoUrl: safeBgVideoUrl,
    };
  }

  const isMediaKind = kind === 'image' || kind === 'video' || kind === 'presentation';
  const rawMediaUrl = typeof obj.mediaUrl === 'string' ? obj.mediaUrl.trim() : '';
  const safeMediaUrl =
    isMediaKind &&
    /^\/api\/v1\/media\/[a-zA-Z0-9_-]+\/file\?workspaceId=[a-zA-Z0-9_-]+$/.test(rawMediaUrl)
      ? rawMediaUrl
      : null;

  const pageCount =
    kind === 'presentation'
      ? Math.max(
          1,
          Math.min(
            200,
            Math.floor(
              typeof obj.pageCount === 'number' && Number.isFinite(obj.pageCount)
                ? obj.pageCount
                : 1,
            ),
          ),
        )
      : undefined;

  const customSecondaryBody = sanitizeString(obj.customSecondaryBody, 16000);

  return {
    id,
    kind,
    title,
    subtitle,
    notes,
    songId: null,
    songSnapshot: null,
    customBody: sanitizeString(obj.customBody, 16000),
    ...(customSecondaryBody ? { customSecondaryBody } : {}),
    layout,
    themeId,
    mediaId:
      isMediaKind && typeof obj.mediaId === 'string'
        ? sanitizeString(obj.mediaId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || null
        : null,
    mediaUrl: safeMediaUrl,
    imageFit:
      (kind === 'image' || kind === 'video') && isImageFitMode(obj.imageFit)
        ? obj.imageFit
        : 'contain',
    ...(pageCount !== undefined ? { pageCount } : {}),
    ...(kind === 'countdown' && obj.countdownConfig && typeof obj.countdownConfig === 'object'
      ? {
          countdownConfig: {
            durationSeconds: Math.max(
              10,
              Math.min(
                7200,
                Math.floor(
                  Number((obj.countdownConfig as Record<string, unknown>).durationSeconds) || 300,
                ),
              ),
            ),
            label: sanitizeString((obj.countdownConfig as Record<string, unknown>).label, 120),
            showOnMain:
              (obj.countdownConfig as Record<string, unknown>).showOnMain !== false,
            showOnStage:
              (obj.countdownConfig as Record<string, unknown>).showOnStage !== false,
            ...sanitizeCountdownAppearance(obj.countdownConfig as Record<string, unknown>),
          },
        }
      : kind === 'countdown'
        ? {
            countdownConfig: {
              durationSeconds: 300,
              label: '',
              showOnMain: true,
              showOnStage: true,
              position: 'top-right' as const,
              size: 'md' as const,
              format: 'mm_ss' as const,
              style: 'card' as const,
            },
          }
        : {}),
    backgroundVideoId: rawBgVideoId,
    backgroundVideoUrl: safeBgVideoUrl,
  };
}

function createInitialState(workspaceId: string, logoTitle = 'Cuelia'): LiveStateSnapshot {
  return {
    workspaceId,
    version: 0,
    scheduleId: null,
    scheduleTitle: '',
    itemId: null,
    itemKind: null,
    itemTitle: '',
    itemSubtitle: '',
    slides: [],
    slideIndex: 0,
    layout: { ...DEFAULT_SLIDE_LAYOUT },
    activeTheme: null,
    backgroundVideoUrl: null,
    videoPlayback: null,
    countdown: null,
    announcement: null,
    automation: { ...DEFAULT_LIVE_AUTOMATION_STATE },
    showSubtitles: true,
    outputMode: 'normal',
    logoTitle,
    logoImageUrl: null,
    stageMessage: '',
    updatedAt: new Date().toISOString(),
    updatedByName: '',
  };
}

export class LiveHub {
  private readonly states = new Map<string, LiveStateSnapshot>();
  private readonly displaysBySocket = new Map<string, DisplayRecord>();

  hydrateStates(snapshots: LiveStateSnapshot[]): void {
    for (const snap of snapshots) {
      if (snap && typeof snap.workspaceId === 'string' && snap.workspaceId.trim().length > 0) {
        this.states.set(snap.workspaceId, snap);
      }
    }
  }

  getState(workspaceId: string, defaultLogoTitle = 'Cuelia'): LiveStateSnapshot {
    const existing = this.states.get(workspaceId);
    if (existing) return existing;
    const initial = createInitialState(workspaceId, defaultLogoTitle);
    this.states.set(workspaceId, initial);
    return initial;
  }

  listDisplays(workspaceId: string): ConnectedDisplay[] {
    const result: ConnectedDisplay[] = [];
    for (const record of this.displaysBySocket.values()) {
      if (record.workspaceId === workspaceId) {
        result.push({
          id: record.id,
          profile: record.profile,
          label: record.label,
          workspaceId: record.workspaceId,
          connectedAt: record.connectedAt,
        });
      }
    }
    return result.sort((a, b) => a.connectedAt.localeCompare(b.connectedAt));
  }

  registerDisplay(input: {
    socketId: string;
    displayId?: string;
    profile: OutputProfile;
    label?: string;
    workspaceId: string;
  }): DisplayRecord {
    const cleanId = sanitizeString(input.displayId, 64) || `dsp_${input.socketId.slice(0, 8)}`;
    const normalizedProfile: OutputProfile = isOutputProfile(input.profile)
      ? input.profile
      : 'main';
    const defaultLabel =
      normalizedProfile === 'stage'
        ? 'Monitor palco'
        : normalizedProfile === 'obs'
          ? 'Overlay OBS'
          : 'Display principale';
    const record: DisplayRecord = {
      id: cleanId,
      socketId: input.socketId,
      profile: normalizedProfile,
      label: sanitizeString(input.label, 80) || defaultLabel,
      workspaceId: input.workspaceId,
      connectedAt: new Date().toISOString(),
    };
    this.displaysBySocket.set(input.socketId, record);
    return record;
  }

  unregisterDisplay(socketId: string): DisplayRecord | null {
    const existing = this.displaysBySocket.get(socketId) ?? null;
    if (existing) {
      this.displaysBySocket.delete(socketId);
    }
    return existing;
  }

  updateDisplayProfile(
    workspaceId: string,
    displayId: string,
    profile: OutputProfile,
  ): DisplayRecord | null {
    for (const record of this.displaysBySocket.values()) {
      if (record.workspaceId === workspaceId && record.id === displayId) {
        record.profile = profile;
        return record;
      }
    }
    return null;
  }

  executeCommand(input: {
    workspaceId: string;
    logoTitle: string;
    actorName: string;
    payload: LiveCommandPayload;
    resolvedTheme?: PresentationTheme | null;
    hasResolvedTheme?: boolean;
  }):
    | {
        ok: true;
        state: LiveStateSnapshot;
        displays: ConnectedDisplay[];
        updatedDisplay?: DisplayRecord;
      }
    | { ok: false; error: string } {
    const current = this.getState(input.workspaceId, input.logoTitle);
    const { payload } = input;
    const now = new Date().toISOString();

    switch (payload.action) {
      case 'go_live': {
        const cleanItem = sanitizeScheduleItem(payload.item);
        if (!cleanItem) {
          return { ok: false, error: 'INVALID_LIVE_ITEM' };
        }
        const slides = generateScheduleItemSlides(cleanItem);
        const rawIndex =
          typeof payload.slideIndex === 'number' && Number.isInteger(payload.slideIndex)
            ? payload.slideIndex
            : 0;
        const clampedIndex =
          slides.length > 0 ? Math.min(Math.max(0, rawIndex), slides.length - 1) : 0;

        const nextTheme = input.hasResolvedTheme
          ? (input.resolvedTheme ?? null)
          : current.activeTheme;

        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          scheduleId:
            typeof payload.scheduleId === 'string' && payload.scheduleId.trim().length > 0
              ? sanitizeString(payload.scheduleId, 64)
              : null,
          scheduleTitle: sanitizeString(payload.scheduleTitle, 160),
          itemId: cleanItem.id,
          itemKind: cleanItem.kind,
          itemTitle: cleanItem.title,
          itemSubtitle: cleanItem.subtitle,
          slides,
          slideIndex: clampedIndex,
          layout: cleanItem.layout,
          activeTheme: nextTheme,
          backgroundVideoUrl: cleanItem.backgroundVideoUrl ?? null,
          ...(cleanItem.kind === 'countdown' && cleanItem.countdownConfig
            ? {
                countdown: {
                  active: true,
                  running: true,
                  label: cleanItem.countdownConfig.label,
                  targetIso: new Date(
                    Date.now() + cleanItem.countdownConfig.durationSeconds * 1000,
                  ).toISOString(),
                  remainingSeconds: cleanItem.countdownConfig.durationSeconds,
                  durationSeconds: cleanItem.countdownConfig.durationSeconds,
                  showOnMain: cleanItem.countdownConfig.showOnMain,
                  showOnStage: cleanItem.countdownConfig.showOnStage,
                  position: cleanItem.countdownConfig.position ?? 'top-right',
                  size: cleanItem.countdownConfig.size ?? 'md',
                  format: cleanItem.countdownConfig.format ?? 'mm_ss',
                  style: cleanItem.countdownConfig.style ?? 'card',
                },
              }
            : current.itemKind === 'countdown' && current.countdown?.active
              ? {
                  countdown: {
                    ...current.countdown,
                    active: false,
                    running: false,
                    targetIso: null,
                  },
                }
              : {}),
          videoPlayback:
            cleanItem.kind === 'video'
              ? {
                  playing: true,
                  muted: false,
                  loop: false,
                  commandSeq: (current.videoPlayback?.commandSeq ?? 0) + 1,
                  lastAction: 'init',
                }
              : null,
          // Sending an item live exits black/clear/logo automatically so the operator sees it on screen.
          outputMode: 'normal',
          logoTitle: input.logoTitle || current.logoTitle,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'next': {
        if (current.slides.length === 0) {
          return { ok: true, state: current, displays: this.listDisplays(input.workspaceId) };
        }
        const nextIndex = Math.min(current.slides.length - 1, current.slideIndex + 1);
        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          slideIndex: nextIndex,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'prev': {
        if (current.slides.length === 0) {
          return { ok: true, state: current, displays: this.listDisplays(input.workspaceId) };
        }
        const prevIndex = Math.max(0, current.slideIndex - 1);
        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          slideIndex: prevIndex,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'goto': {
        if (
          typeof payload.slideIndex !== 'number' ||
          !Number.isInteger(payload.slideIndex) ||
          payload.slideIndex < 0
        ) {
          return { ok: false, error: 'INVALID_SLIDE_INDEX' };
        }
        if (current.slides.length === 0) {
          return { ok: true, state: current, displays: this.listDisplays(input.workspaceId) };
        }
        const clampedIndex = Math.min(current.slides.length - 1, payload.slideIndex);
        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          slideIndex: clampedIndex,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'set_mode': {
        if (!isLiveOutputMode(payload.outputMode)) {
          return { ok: false, error: 'INVALID_OUTPUT_MODE' };
        }
        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          outputMode: payload.outputMode,
          logoTitle: input.logoTitle || current.logoTitle,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'set_theme': {
        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          activeTheme: input.resolvedTheme ?? null,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'set_background_video': {
        const safeVideoUrl = sanitizeLocalMediaUrl(payload.backgroundVideoUrl);
        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          backgroundVideoUrl: safeVideoUrl,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'set_logo_image': {
        const safeLogoUrl = sanitizeLocalMediaUrl(payload.logoImageUrl);
        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          logoImageUrl: safeLogoUrl,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'control_video': {
        if (!isVideoControlAction(payload.videoControl)) {
          return { ok: false, error: 'INVALID_VIDEO_CONTROL' };
        }
        const prev = current.videoPlayback ?? {
          playing: true,
          muted: false,
          loop: false,
          commandSeq: 0,
          lastAction: 'init' as const,
        };
        const action = payload.videoControl;
        const nextPlayback = {
          playing:
            action === 'play' || action === 'restart'
              ? true
              : action === 'pause'
                ? false
                : prev.playing,
          muted: action === 'toggle_mute' ? !prev.muted : prev.muted,
          loop: action === 'toggle_loop' ? !prev.loop : prev.loop,
          commandSeq: prev.commandSeq + 1,
          lastAction: action,
        };
        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          videoPlayback: nextPlayback,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'set_countdown': {
        const raw = payload.countdown;
        if (!raw || typeof raw !== 'object') {
          return { ok: false, error: 'INVALID_COUNTDOWN' };
        }
        const prev: LiveCountdownState = current.countdown ?? {
          active: false,
          running: false,
          label: '',
          targetIso: null,
          remainingSeconds: 300,
          durationSeconds: 300,
          showOnMain: true,
          showOnStage: true,
        };
        const cmd = raw.command ?? 'start';
        const label =
          raw.label !== undefined ? sanitizeString(raw.label, 80) : prev.label;
        const showOnMain =
          typeof raw.showOnMain === 'boolean' ? raw.showOnMain : prev.showOnMain;
        const showOnStage =
          typeof raw.showOnStage === 'boolean' ? raw.showOnStage : prev.showOnStage;
        const appearance = {
          position: pickEnum<CountdownPosition>(
            raw.position,
            COUNTDOWN_POSITIONS,
            prev.position ?? 'top-right',
          ),
          size: pickEnum<CountdownSize>(raw.size, COUNTDOWN_SIZES, prev.size ?? 'md'),
          format: pickEnum<CountdownFormat>(raw.format, COUNTDOWN_FORMATS, prev.format ?? 'mm_ss'),
          style: pickEnum<CountdownStyle>(raw.style, COUNTDOWN_STYLES, prev.style ?? 'card'),
        };
        const requestedDuration =
          typeof raw.durationSeconds === 'number' && Number.isFinite(raw.durationSeconds)
            ? Math.max(5, Math.min(7200, Math.floor(raw.durationSeconds)))
            : prev.durationSeconds;

        let nextCountdown: LiveCountdownState;
        if (cmd === 'stop') {
          nextCountdown = {
            ...prev,
            ...appearance,
            active: false,
            running: false,
            targetIso: null,
          };
        } else if (cmd === 'pause') {
          const remaining = prev.targetIso
            ? Math.max(
                0,
                Math.ceil((new Date(prev.targetIso).getTime() - Date.now()) / 1000),
              )
            : prev.remainingSeconds;
          nextCountdown = {
            ...prev,
            ...appearance,
            active: true,
            running: false,
            label,
            targetIso: null,
            remainingSeconds: remaining,
            showOnMain,
            showOnStage,
          };
        } else if (cmd === 'resume') {
          const remaining = Math.max(1, prev.remainingSeconds || requestedDuration);
          nextCountdown = {
            ...prev,
            ...appearance,
            active: true,
            running: true,
            label,
            targetIso: new Date(Date.now() + remaining * 1000).toISOString(),
            remainingSeconds: remaining,
            showOnMain,
            showOnStage,
          };
        } else if (cmd === 'reset') {
          nextCountdown = {
            ...appearance,
            active: true,
            running: false,
            label,
            targetIso: null,
            remainingSeconds: requestedDuration,
            durationSeconds: requestedDuration,
            showOnMain,
            showOnStage,
          };
        } else {
          // 'start'
          nextCountdown = {
            ...appearance,
            active: true,
            running: true,
            label,
            targetIso: new Date(Date.now() + requestedDuration * 1000).toISOString(),
            remainingSeconds: requestedDuration,
            durationSeconds: requestedDuration,
            showOnMain,
            showOnStage,
          };
        }

        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          countdown: nextCountdown,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'set_announcement': {
        const raw = payload.announcement;
        if (!raw) {
          const nextState: LiveStateSnapshot = {
            ...current,
            version: current.version + 1,
            announcement: null,
            updatedAt: now,
            updatedByName: input.actorName,
          };
          this.states.set(input.workspaceId, nextState);
          return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
        }
        const text = sanitizeString(raw.text, 320);
        const active = raw.active !== undefined ? Boolean(raw.active) && text.length > 0 : text.length > 0;
        const style: LiveAnnouncementState['style'] =
          raw.style === 'ticker' ? 'ticker' : 'banner';
        const position: LiveAnnouncementState['position'] =
          raw.position === 'top' ? 'top' : 'bottom';

        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          announcement: active ? { active: true, text, style, position } : null,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'set_stage_message': {
        const stageMessage = sanitizeString(payload.stageMessage, 240);
        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          stageMessage,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'set_automation': {
        const raw = payload.automation;
        if (!raw || typeof raw !== 'object') {
          return { ok: false, error: 'INVALID_AUTOMATION' };
        }
        const prev: LiveAutomationState = current.automation ?? {
          ...DEFAULT_LIVE_AUTOMATION_STATE,
        };
        const nextMode = isAutomationMode(raw.mode) ? raw.mode : prev.mode;
        const nextProvider = isSttProviderId(raw.provider) ? raw.provider : prev.provider;
        const nextLang =
          typeof raw.language === 'string' && raw.language.trim().length > 0
            ? sanitizeString(raw.language, 16)
            : prev.language;
        const nextThreshold =
          typeof raw.confidenceThreshold === 'number' && Number.isFinite(raw.confidenceThreshold)
            ? Math.max(0.25, Math.min(0.95, Number(raw.confidenceThreshold.toFixed(2))))
            : prev.confidenceThreshold;
        const nextAllowJumps =
          typeof raw.allowSectionJumps === 'boolean'
            ? raw.allowSectionJumps
            : prev.allowSectionJumps;

        const nextAutomation: LiveAutomationState = {
          ...prev,
          mode: nextMode,
          provider: nextProvider,
          language: nextLang,
          confidenceThreshold: nextThreshold,
          allowSectionJumps: nextAllowJumps,
          ...(nextMode === 'off' ? { autoAdvanced: false } : {}),
          updatedAt: now,
        };

        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          automation: nextAutomation,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'ingest_transcript': {
        const raw = payload.transcript;
        const rawText =
          typeof raw === 'string'
            ? raw
            : raw && typeof raw === 'object' && typeof raw.text === 'string'
              ? raw.text
              : '';
        const rawProvider =
          raw && typeof raw === 'object' && isSttProviderId(raw.provider)
            ? raw.provider
            : undefined;
        const text = sanitizeString(rawText, 480);
        if (!text) {
          return { ok: false, error: 'EMPTY_TRANSCRIPT' };
        }
        const prev: LiveAutomationState = current.automation ?? {
          ...DEFAULT_LIVE_AUTOMATION_STATE,
        };
        if (prev.mode === 'off') {
          return { ok: false, error: 'AUTOMATION_DISABLED' };
        }

        const match = matchTranscriptToSlides(text, current.slides, current.slideIndex, {
          allowSectionJumps: prev.allowSectionJumps,
        });

        const shouldAutoAdvance =
          prev.mode === 'auto' &&
          match.matchedSlideIndex !== null &&
          match.matchedSlideIndex !== current.slideIndex &&
          match.confidence >= prev.confidenceThreshold;

        const nextSlideIndex =
          shouldAutoAdvance && match.matchedSlideIndex !== null
            ? match.matchedSlideIndex
            : current.slideIndex;

        const nextAutomation: LiveAutomationState = {
          ...prev,
          ...(rawProvider ? { provider: rawProvider } : {}),
          lastTranscript: text,
          matchedSlideIndex: match.matchedSlideIndex,
          matchedSectionLabel: match.matchedSectionLabel,
          confidence: match.confidence,
          predictedNextSlideIndex: match.predictedNextSlideIndex,
          predictedNextSectionLabel: match.predictedNextSectionLabel,
          autoAdvanced: shouldAutoAdvance,
          autoAdvanceCount: (prev.autoAdvanceCount ?? 0) + (shouldAutoAdvance ? 1 : 0),
          updatedAt: now,
        };

        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          slideIndex: nextSlideIndex,
          automation: nextAutomation,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'set_subtitles': {
        const nextShow =
          typeof payload.showSubtitles === 'boolean'
            ? payload.showSubtitles
            : !(current.showSubtitles ?? true);
        const nextState: LiveStateSnapshot = {
          ...current,
          version: current.version + 1,
          showSubtitles: nextShow,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'clear_live': {
        const nextState: LiveStateSnapshot = {
          ...createInitialState(input.workspaceId, input.logoTitle || current.logoTitle),
          activeTheme: current.activeTheme,
          logoImageUrl: current.logoImageUrl ?? null,
          countdown:
            current.itemKind === 'countdown' && current.countdown?.active
              ? {
                  ...current.countdown,
                  active: false,
                  running: false,
                  targetIso: null,
                }
              : current.countdown,
          announcement: current.announcement,
          automation: current.automation
            ? {
                ...current.automation,
                matchedSlideIndex: null,
                matchedSectionLabel: null,
                confidence: 0,
                predictedNextSlideIndex: null,
                predictedNextSectionLabel: null,
                autoAdvanced: false,
              }
            : { ...DEFAULT_LIVE_AUTOMATION_STATE },
          version: current.version + 1,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'assign_display_profile': {
        const displayId = sanitizeString(payload.displayId, 64);
        const profile = isOutputProfile(payload.profile) ? payload.profile : null;
        if (!displayId || !profile) {
          return { ok: false, error: 'INVALID_DISPLAY_PROFILE' };
        }
        const updatedDisplay = this.updateDisplayProfile(input.workspaceId, displayId, profile);
        if (!updatedDisplay) {
          return { ok: false, error: 'DISPLAY_NOT_FOUND' };
        }
        return {
          ok: true,
          state: current,
          displays: this.listDisplays(input.workspaceId),
          updatedDisplay,
        };
      }

      default:
        return { ok: false, error: 'UNKNOWN_COMMAND' };
    }
  }
}

