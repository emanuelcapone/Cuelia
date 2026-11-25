import {
  DEFAULT_SLIDE_LAYOUT,
  generateScheduleItemSlides,
  isImageFitMode,
  isLiveOutputMode,
  isScheduleItemKind,
  type ConnectedDisplay,
  type LiveCommandPayload,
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

function sanitizeScheduleItem(raw: unknown): ScheduleItem | null {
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

  if (kind === 'song' && obj.songSnapshot && typeof obj.songSnapshot === 'object') {
    const snap = obj.songSnapshot as Record<string, unknown>;
    const rawSections = Array.isArray(snap.sections) ? snap.sections : [];
    const sections = rawSections
      .slice(0, 60)
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s, idx) => ({
        id: sanitizeString(s.id, 48) || `sec_${idx + 1}`,
        type:
          typeof s.type === 'string' &&
          ['verse', 'chorus', 'pre_chorus', 'bridge', 'intro', 'outro', 'tag'].includes(s.type)
            ? (s.type as 'verse' | 'chorus' | 'pre_chorus' | 'bridge' | 'intro' | 'outro' | 'tag')
            : 'verse',
        label: sanitizeString(s.label, 60) || `Sezione ${idx + 1}`,
        lyrics: sanitizeString(s.lyrics, 8000),
      }))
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
    };
  }

  const rawMediaUrl = typeof obj.mediaUrl === 'string' ? obj.mediaUrl.trim() : '';
  const safeMediaUrl =
    kind === 'image' &&
    /^\/api\/v1\/media\/[a-zA-Z0-9_-]+\/file\?workspaceId=[a-zA-Z0-9_-]+$/.test(rawMediaUrl)
      ? rawMediaUrl
      : null;

  return {
    id,
    kind,
    title,
    subtitle,
    notes,
    songId: null,
    songSnapshot: null,
    customBody: sanitizeString(obj.customBody, 16000),
    layout,
    themeId,
    mediaId:
      kind === 'image' && typeof obj.mediaId === 'string'
        ? sanitizeString(obj.mediaId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || null
        : null,
    mediaUrl: safeMediaUrl,
    imageFit: kind === 'image' && isImageFitMode(obj.imageFit) ? obj.imageFit : 'contain',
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
    outputMode: 'normal',
    logoTitle,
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
    const defaultLabel = input.profile === 'stage' ? 'Monitor palco' : 'Display principale';
    const record: DisplayRecord = {
      id: cleanId,
      socketId: input.socketId,
      profile: input.profile === 'stage' ? 'stage' : 'main',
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

      case 'clear_live': {
        const nextState: LiveStateSnapshot = {
          ...createInitialState(input.workspaceId, input.logoTitle || current.logoTitle),
          activeTheme: current.activeTheme,
          version: current.version + 1,
          updatedAt: now,
          updatedByName: input.actorName,
        };
        this.states.set(input.workspaceId, nextState);
        return { ok: true, state: nextState, displays: this.listDisplays(input.workspaceId) };
      }

      case 'assign_display_profile': {
        const displayId = sanitizeString(payload.displayId, 64);
        const profile = payload.profile === 'stage' ? 'stage' : payload.profile === 'main' ? 'main' : null;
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
