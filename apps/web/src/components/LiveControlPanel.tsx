import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Socket } from 'socket.io-client';
import {
  DEFAULT_SLIDE_LAYOUT,
  LIVE_OUTPUT_MODES,
  generateScheduleItemSlides,
  type ConnectedDisplay,
  type ImageFitMode,
  type LiveCommandAck,
  type LiveCommandPayload,
  type LiveOutputMode,
  type LiveStateSnapshot,
  type OutputProfile,
  type PresentationTheme,
  type Schedule,
  type ScheduleItem,
  type Song,
} from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import { apiFetch } from '../lib/auth-api';
import { listSchedules } from '../lib/schedules-api';
import { listSongs } from '../lib/songs-api';
import { listThemes } from '../lib/themes-api';

const IMAGE_FIT_CLASSES: Record<ImageFitMode, string> = {
  contain: 'object-contain',
  cover: 'object-cover',
  fill: 'object-fill',
};

interface LiveControlPanelProps {
  t: Messages;
  workspaceId: string;
  workspaceName: string;
  canControlLive: boolean;
  socket: Socket | null;
}

interface ShortcutMap {
  goLive: string;
  next: string;
  prev: string;
  black: string;
  clear: string;
  logo: string;
}

const DEFAULT_SHORTCUTS: ShortcutMap = {
  goLive: 'Enter',
  next: 'ArrowRight',
  prev: 'ArrowLeft',
  black: 'b',
  clear: 'c',
  logo: 'l',
};

const SHORTCUTS_STORAGE_KEY = 'cuelia:live-shortcuts';

function loadShortcuts(): ShortcutMap {
  try {
    const raw = localStorage.getItem(SHORTCUTS_STORAGE_KEY);
    if (!raw) return DEFAULT_SHORTCUTS;
    const parsed = JSON.parse(raw) as Partial<ShortcutMap>;
    return {
      goLive: typeof parsed.goLive === 'string' && parsed.goLive ? parsed.goLive : DEFAULT_SHORTCUTS.goLive,
      next: typeof parsed.next === 'string' && parsed.next ? parsed.next : DEFAULT_SHORTCUTS.next,
      prev: typeof parsed.prev === 'string' && parsed.prev ? parsed.prev : DEFAULT_SHORTCUTS.prev,
      black: typeof parsed.black === 'string' && parsed.black ? parsed.black : DEFAULT_SHORTCUTS.black,
      clear: typeof parsed.clear === 'string' && parsed.clear ? parsed.clear : DEFAULT_SHORTCUTS.clear,
      logo: typeof parsed.logo === 'string' && parsed.logo ? parsed.logo : DEFAULT_SHORTCUTS.logo,
    };
  } catch {
    return DEFAULT_SHORTCUTS;
  }
}

function songToQuickScheduleItem(song: Song): ScheduleItem {
  const sections = song.sections.map((s) => ({ ...s }));
  const order = song.defaultOrder.length > 0 ? [...song.defaultOrder] : sections.map((s) => s.id);
  return {
    id: `quick_${song.id}`,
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
    layout: { ...DEFAULT_SLIDE_LAYOUT },
  };
}

function formatKeyBadge(key: string): string {
  if (key === 'ArrowRight') return '→';
  if (key === 'ArrowLeft') return '←';
  if (key === ' ') return 'Space';
  return key.length === 1 ? key.toUpperCase() : key;
}

export function LiveControlPanel({
  t,
  workspaceId,
  workspaceName,
  canControlLive,
  socket,
}: LiveControlPanelProps) {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [themes, setThemes] = useState<PresentationTheme[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [songQuery, setSongQuery] = useState('');

  // Preview state is strictly local & independent of Live (RF-04).
  const [previewItem, setPreviewItem] = useState<ScheduleItem | null>(null);
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);

  // Authoritative server Live state & connected displays (RF-05, RF-10).
  const [liveState, setLiveState] = useState<LiveStateSnapshot | null>(null);
  const [displays, setDisplays] = useState<ConnectedDisplay[]>([]);
  const [stageMessageInput, setStageMessageInput] = useState('');
  const [copiedUrlKind, setCopiedUrlKind] = useState<'main' | 'stage' | 'remote' | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Configurable keyboard shortcuts (RF-04).
  const [shortcuts, setShortcuts] = useState<ShortcutMap>(() => loadShortcuts());
  const [showShortcuts, setShowShortcuts] = useState(false);

  const selectedSchedule = useMemo(
    () => schedules.find((s) => s.id === selectedScheduleId) ?? null,
    [schedules, selectedScheduleId],
  );

  const previewSlides = useMemo(
    () => (previewItem ? generateScheduleItemSlides(previewItem) : []),
    [previewItem],
  );

  const filteredSongs = useMemo(() => {
    const q = songQuery.trim().toLowerCase();
    if (!q) return songs.slice(0, 8);
    return songs
      .filter(
        (song) =>
          song.title.toLowerCase().includes(q) ||
          song.author.toLowerCase().includes(q) ||
          song.tags.some((tag) => tag.toLowerCase().includes(q)),
      )
      .slice(0, 10);
  }, [songs, songQuery]);

  // Load workspace schedules, songs, and initial live snapshot.
  useEffect(() => {
    let active = true;
    setLoading(true);
    setPreviewItem(null);
    setPreviewSlideIndex(0);
    setErrorText(null);

    async function loadInitial() {
      try {
        const [scheduleRes, songRes, themeRes, liveRes] = await Promise.all([
          listSchedules({ workspaceId, includeArchived: false }),
          listSongs({ workspaceId, includeArchived: false }),
          listThemes(workspaceId),
          apiFetch<{ state: LiveStateSnapshot; displays: ConnectedDisplay[] }>(
            `/api/v1/live/state?workspaceId=${encodeURIComponent(workspaceId)}`,
          ),
        ]);
        if (!active) return;
        setSchedules(scheduleRes.schedules);
        setSongs(songRes.songs);
        setThemes(themeRes);
        const firstSchedule = scheduleRes.schedules[0] ?? null;
        setSelectedScheduleId(firstSchedule?.id ?? '');
        if (firstSchedule && firstSchedule.items[0]) {
          setPreviewItem(firstSchedule.items[0]);
        }
        setLiveState(liveRes.data.state);
        setDisplays(liveRes.data.displays);
        setStageMessageInput(liveRes.data.state.stageMessage);
      } catch {
        if (active) setErrorText(t.genericError);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadInitial();
    return () => {
      active = false;
    };
  }, [workspaceId, t.genericError]);

  // Subscribe to Socket.IO realtime live state & display registry updates.
  useEffect(() => {
    if (!socket) return;

    function syncSubscription() {
      socket?.emit(
        'live:subscribe',
        { workspaceId },
        (res: { ok?: boolean; state?: LiveStateSnapshot; displays?: ConnectedDisplay[] }) => {
          if (res?.ok) {
            if (res.state) setLiveState(res.state);
            if (res.displays) setDisplays(res.displays);
          }
        },
      );
    }

    function onLiveState(incoming: LiveStateSnapshot) {
      if (incoming.workspaceId === workspaceId) {
        setLiveState(incoming);
      }
    }

    function onLiveDisplays(payload: { workspaceId: string; displays: ConnectedDisplay[] }) {
      if (payload.workspaceId === workspaceId) {
        setDisplays(payload.displays);
      }
    }

    socket.on('connect', syncSubscription);
    socket.on('live:state', onLiveState);
    socket.on('live:displays', onLiveDisplays);

    if (socket.connected) {
      syncSubscription();
    }

    return () => {
      socket.off('connect', syncSubscription);
      socket.off('live:state', onLiveState);
      socket.off('live:displays', onLiveDisplays);
    };
  }, [socket, workspaceId]);

  const sendCommand = useCallback(
    (command: Omit<LiveCommandPayload, 'workspaceId'>) => {
      if (!canControlLive || !socket) return;
      setErrorText(null);
      socket.emit(
        'live:command',
        { ...command, workspaceId } satisfies LiveCommandPayload,
        (ack: LiveCommandAck) => {
          if (!ack?.ok) {
            setErrorText(
              ack?.error === 'REMOTE_CONTROL_DISABLED' ? t.remoteDisabledNotice : t.genericError,
            );
            return;
          }
          if (ack.state) setLiveState(ack.state);
          if (ack.displays) setDisplays(ack.displays);
        },
      );
    },
    [canControlLive, socket, workspaceId, t.genericError, t.remoteDisabledNotice],
  );

  const handleGoLive = useCallback(() => {
    if (!previewItem || !canControlLive) return;
    sendCommand({
      action: 'go_live',
      scheduleId: selectedSchedule?.id ?? null,
      scheduleTitle: selectedSchedule?.title ?? '',
      item: previewItem,
      slideIndex: previewSlideIndex,
    });
  }, [previewItem, canControlLive, sendCommand, selectedSchedule, previewSlideIndex]);

  const toggleOutputMode = useCallback(
    (targetMode: LiveOutputMode) => {
      const currentMode = liveState?.outputMode ?? 'normal';
      const nextMode: LiveOutputMode =
        targetMode !== 'normal' && currentMode === targetMode ? 'normal' : targetMode;
      sendCommand({ action: 'set_mode', outputMode: nextMode });
    },
    [liveState?.outputMode, sendCommand],
  );

  // Global keyboard shortcuts (disabled inside text inputs).
  useEffect(() => {
    if (!canControlLive) return;

    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const pressed = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const match = (binding: string) =>
        (binding.length === 1 ? binding.toLowerCase() : binding) === pressed;

      if (match(shortcuts.next) || event.key === 'PageDown') {
        event.preventDefault();
        sendCommand({ action: 'next' });
      } else if (match(shortcuts.prev) || event.key === 'PageUp') {
        event.preventDefault();
        sendCommand({ action: 'prev' });
      } else if (match(shortcuts.goLive) && previewItem) {
        event.preventDefault();
        handleGoLive();
      } else if (match(shortcuts.black)) {
        event.preventDefault();
        toggleOutputMode('black');
      } else if (match(shortcuts.clear)) {
        event.preventDefault();
        toggleOutputMode('clear');
      } else if (match(shortcuts.logo)) {
        event.preventDefault();
        toggleOutputMode('logo');
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canControlLive, shortcuts, sendCommand, handleGoLive, previewItem, toggleOutputMode]);

  function updateShortcut(field: keyof ShortcutMap, rawValue: string) {
    const clean = rawValue.trim();
    if (!clean) return;
    const next: ShortcutMap = { ...shortcuts, [field]: clean };
    setShortcuts(next);
    try {
      localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
  }

  function resetShortcuts() {
    setShortcuts(DEFAULT_SHORTCUTS);
    try {
      localStorage.removeItem(SHORTCUTS_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }

  function handleSendStageMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendCommand({ action: 'set_stage_message', stageMessage: stageMessageInput });
  }

  const mainDisplayPath = `/display/main?workspace=${encodeURIComponent(workspaceId)}`;
  const stageDisplayPath = `/display/stage?workspace=${encodeURIComponent(workspaceId)}`;
  const remoteControlPath = `/remote?workspace=${encodeURIComponent(workspaceId)}`;

  async function copyDisplayUrl(kind: 'main' | 'stage' | 'remote') {
    const path =
      kind === 'main'
        ? mainDisplayPath
        : kind === 'stage'
          ? stageDisplayPath
          : remoteControlPath;
    const fullUrl = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedUrlKind(kind);
      window.setTimeout(() => setCopiedUrlKind(null), 2000);
    } catch {
      // Clipboard may be unavailable in non-secure origins.
    }
  }

  const currentLiveSlide = liveState ? (liveState.slides[liveState.slideIndex] ?? null) : null;
  const nextLiveSlide = liveState ? (liveState.slides[liveState.slideIndex + 1] ?? null) : null;
  const currentPreviewSlide = previewSlides[previewSlideIndex] ?? null;
  const liveMode: LiveOutputMode = liveState?.outputMode ?? 'normal';

  return (
    <div className="space-y-6">
      {!canControlLive && (
        <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          {t.liveReadOnlyNotice}
        </p>
      )}

      {errorText && (
        <p
          role="alert"
          className="rounded-md border border-red-400/50 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300"
        >
          {errorText}
        </p>
      )}

      {/* Main studio split: Left Source Rail + Right Dual Preview/Live Monitors */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[290px_1fr]">
        {/* Left rail: Active schedule + quick library lookup */}
        <aside className="space-y-5 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-2">
            <label htmlFor="live-schedule-select" className="block text-xs font-semibold">
              {t.liveScheduleSelectLabel}
            </label>
            {loading ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.loading}</p>
            ) : schedules.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.liveNoSchedules}</p>
            ) : (
              <select
                id="live-schedule-select"
                value={selectedScheduleId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedScheduleId(nextId);
                  const found = schedules.find((s) => s.id === nextId);
                  setPreviewItem(found?.items[0] ?? null);
                  setPreviewSlideIndex(0);
                }}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
              >
                {schedules.map((sch) => (
                  <option key={sch.id} value={sch.id}>
                    {sch.title}
                    {sch.serviceDate ? ` (${sch.serviceDate})` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          {selectedSchedule && (
            <div className="space-y-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
              {selectedSchedule.items.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.scheduleEmptyItems}</p>
              ) : (
                <ul className="space-y-1">
                  {selectedSchedule.items.map((item, idx) => {
                    const isPreviewed = previewItem?.id === item.id;
                    const isLive = liveState?.itemId === item.id;
                    const slideCount = generateScheduleItemSlides(item).length;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewItem(item);
                            setPreviewSlideIndex(0);
                          }}
                          className={`flex w-full items-baseline justify-between gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
                            isPreviewed
                              ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40'
                              : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              <span className="mr-1.5 text-xs text-slate-400 tabular-nums">
                                {idx + 1}.
                              </span>
                              {item.title}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                              {t.scheduleItemKinds[item.kind]} · {slideCount} {t.slideCountLabel}
                            </p>
                          </div>
                          {isLive && (
                            <span className="shrink-0 text-[11px] font-semibold text-red-600 dark:text-red-400">
                              {t.liveOnAirTitle}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Quick library lookup so operators can cue any song without editing the schedule */}
          <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-xs font-semibold">{t.liveQuickSongsHeading}</h3>
            <input
              type="search"
              aria-label={t.liveQuickSongsPlaceholder}
              placeholder={t.liveQuickSongsPlaceholder}
              value={songQuery}
              onChange={(e) => setSongQuery(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
            />
            {filteredSongs.length > 0 && (
              <ul className="max-h-48 space-y-1 overflow-y-auto">
                {filteredSongs.map((song) => (
                  <li key={song.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewItem(songToQuickScheduleItem(song));
                        setPreviewSlideIndex(0);
                      }}
                      className="flex w-full items-baseline justify-between gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="truncate font-medium">{song.title}</span>
                      {song.musicalKey && (
                        <span className="shrink-0 text-slate-500 dark:text-slate-400">
                          {song.musicalKey}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Right: Dual Studio Monitors (Preview vs Live) */}
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* PREVIEW MONITOR (strictly independent of Live) */}
            <section
              aria-label={t.livePreviewTitle}
              className="flex flex-col space-y-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
                    {t.livePreviewTitle}
                  </p>
                  <h3 className="truncate text-base font-semibold">
                    {previewItem?.title || '—'}
                  </h3>
                </div>

                {canControlLive && (
                  <button
                    type="button"
                    disabled={!previewItem}
                    onClick={handleGoLive}
                    className="whitespace-nowrap rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    {t.liveGoLiveButton}
                  </button>
                )}
              </div>

              {/* Preview 16:9 canvas */}
              <div className="relative flex aspect-video w-full flex-col justify-between overflow-hidden rounded-md border border-slate-800 bg-slate-950 p-5 text-white">
                {currentPreviewSlide?.imageUrl ? (
                  <>
                    <img
                      src={currentPreviewSlide.imageUrl}
                      alt={currentPreviewSlide.text || previewItem?.title || ''}
                      referrerPolicy="no-referrer"
                      className={`absolute inset-0 h-full w-full ${IMAGE_FIT_CLASSES[currentPreviewSlide.imageFit ?? 'contain']}`}
                    />
                    <div className="relative z-10 flex items-center justify-between text-[11px] text-white">
                      <span className="rounded bg-black/55 px-1.5 py-0.5">
                        {currentPreviewSlide.sectionLabel ?? previewItem?.title ?? ''}
                      </span>
                      {previewSlides.length > 0 && (
                        <span className="rounded bg-black/55 px-1.5 py-0.5 tabular-nums">
                          {previewSlideIndex + 1} / {previewSlides.length}
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex min-h-[1rem] items-center justify-between text-[11px] text-slate-400">
                      <span>{currentPreviewSlide?.sectionLabel ?? ''}</span>
                      {previewSlides.length > 0 && (
                        <span className="tabular-nums">
                          {previewSlideIndex + 1} / {previewSlides.length}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 items-center justify-center text-center">
                      {currentPreviewSlide ? (
                        <p className="whitespace-pre-line text-lg font-semibold leading-snug text-white sm:text-xl">
                          {currentPreviewSlide.text}
                        </p>
                      ) : (
                        <p className="text-xs text-slate-400">{t.livePreviewEmptyMessage}</p>
                      )}
                    </div>

                    <div className="min-h-[1rem] text-right text-[11px] text-slate-400">
                      {previewItem?.subtitle ?? ''}
                    </div>
                  </>
                )}
              </div>

              {/* Preview slide navigation & thumbnails */}
              {previewSlides.length > 0 && (
                <>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      disabled={previewSlideIndex <= 0}
                      onClick={() => setPreviewSlideIndex((i) => Math.max(0, i - 1))}
                      className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.slidePrev}
                    </button>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">
                      {previewSlideIndex + 1} / {previewSlides.length}
                    </span>
                    <button
                      type="button"
                      disabled={previewSlideIndex >= previewSlides.length - 1}
                      onClick={() =>
                        setPreviewSlideIndex((i) => Math.min(previewSlides.length - 1, i + 1))
                      }
                      className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.slideNext}
                    </button>
                  </div>

                  <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto">
                    {previewSlides.map((slide, idx) => (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setPreviewSlideIndex(idx)}
                        className={`rounded border p-2 text-left text-xs transition-colors ${
                          idx === previewSlideIndex
                            ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/50'
                            : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                        }`}
                      >
                        <p className="flex justify-between text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                          <span className="truncate">{slide.sectionLabel ?? ''}</span>
                          <span>#{idx + 1}</span>
                        </p>
                        <p className="mt-1 line-clamp-2 whitespace-pre-line text-slate-800 dark:text-slate-200">
                          {slide.text}
                        </p>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>

            {/* LIVE MONITOR (authoritative projection state) */}
            <section
              aria-label={t.liveOnAirTitle}
              className="flex flex-col space-y-4 rounded-lg border border-red-500/40 bg-white p-4 dark:border-red-500/40 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-red-600 dark:text-red-400">
                    {t.liveOnAirTitle} · {t.liveModes[liveMode]}
                  </p>
                  <h3 className="truncate text-base font-semibold">
                    {liveState?.itemTitle || '—'}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canControlLive && (
                    <>
                      <label className="flex items-center gap-1.5 text-xs">
                        <span className="sr-only">{t.liveThemeLabel}</span>
                        <select
                          aria-label={t.liveThemeLabel}
                          value={liveState?.activeTheme?.id ?? ''}
                          onChange={(e) =>
                            sendCommand({
                              action: 'set_theme',
                              themeId: e.target.value || null,
                            })
                          }
                          className="max-w-[160px] rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                        >
                          <option value="">{t.liveThemeBuiltinDefault}</option>
                          {themes.map((th) => (
                            <option key={th.id} value={th.id}>
                              {th.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowShortcuts((v) => !v)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        {t.liveShortcutsToggle}
                      </button>
                      {liveState?.itemId && (
                        <button
                          type="button"
                          onClick={() => sendCommand({ action: 'clear_live' })}
                          className="rounded border border-red-400/60 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-500/10 dark:text-red-300"
                        >
                          {t.liveClearLiveButton}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Live 16:9 representation */}
              <div
                className="relative flex aspect-video w-full flex-col justify-between overflow-hidden rounded-md border border-slate-800 bg-black p-5 text-white"
                style={
                  liveMode !== 'black' && liveState?.activeTheme?.mainStyle
                    ? {
                        background:
                          liveState.activeTheme.mainStyle.backgroundType === 'gradient'
                            ? `linear-gradient(135deg, ${liveState.activeTheme.mainStyle.backgroundColor}, ${liveState.activeTheme.mainStyle.backgroundGradientEnd})`
                            : liveState.activeTheme.mainStyle.backgroundColor,
                        color: liveState.activeTheme.mainStyle.textColor,
                      }
                    : undefined
                }
              >
                {liveMode !== 'black' &&
                  liveState?.activeTheme?.mainStyle.backgroundType === 'image' &&
                  liveState.activeTheme.mainStyle.backgroundImageUrl &&
                  !currentLiveSlide?.imageUrl && (
                    <>
                      <img
                        src={liveState.activeTheme.mainStyle.backgroundImageUrl}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-black"
                        style={{
                          opacity: liveState.activeTheme.mainStyle.overlayOpacity,
                        }}
                      />
                    </>
                  )}

                {liveMode === 'normal' && currentLiveSlide?.imageUrl ? (
                  <>
                    <img
                      src={currentLiveSlide.imageUrl}
                      alt={currentLiveSlide.text || liveState?.itemTitle || ''}
                      referrerPolicy="no-referrer"
                      className={`absolute inset-0 z-10 h-full w-full ${IMAGE_FIT_CLASSES[currentLiveSlide.imageFit ?? 'contain']}`}
                    />
                    <div className="relative z-20 flex items-center justify-between text-[11px] text-white">
                      <span className="rounded bg-black/55 px-1.5 py-0.5">
                        {currentLiveSlide.sectionLabel ?? liveState?.itemTitle ?? ''}
                      </span>
                      {liveState && liveState.slides.length > 0 && (
                        <span className="rounded bg-black/55 px-1.5 py-0.5 tabular-nums">
                          {liveState.slideIndex + 1} / {liveState.slides.length}
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="relative z-10 flex min-h-[1rem] items-center justify-between text-[11px] opacity-75">
                      <span>{currentLiveSlide?.sectionLabel ?? ''}</span>
                      {liveState && liveState.slides.length > 0 && (
                        <span className="tabular-nums">
                          {liveState.slideIndex + 1} / {liveState.slides.length}
                        </span>
                      )}
                    </div>

                    <div className="relative z-10 flex flex-1 items-center justify-center text-center">
                      {liveMode === 'black' ? (
                        <p className="text-xs font-medium text-slate-500">{t.liveModes.black}</p>
                      ) : liveMode === 'clear' ? (
                        <p className="text-xs font-medium text-slate-400">{t.liveModes.clear}</p>
                      ) : liveMode === 'logo' ? (
                        <p className="text-xl font-semibold tracking-tight">
                          {liveState?.logoTitle || workspaceName}
                        </p>
                      ) : currentLiveSlide ? (
                        <p className="whitespace-pre-line text-lg font-semibold leading-snug sm:text-xl">
                          {currentLiveSlide.text}
                        </p>
                      ) : (
                        <p className="text-xs opacity-70">{t.liveIdleMessage}</p>
                      )}
                    </div>

                    <div className="relative z-10 min-h-[1rem] text-right text-[11px] opacity-75">
                      {liveState?.itemSubtitle ?? ''}
                    </div>
                  </>
                )}
              </div>

              {/* Live transport + output modes */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!canControlLive || !liveState || liveState.slideIndex <= 0}
                      onClick={() => sendCommand({ action: 'prev' })}
                      className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.slidePrev} ({formatKeyBadge(shortcuts.prev)})
                    </button>
                    <button
                      type="button"
                      disabled={
                        !canControlLive ||
                        !liveState ||
                        liveState.slides.length === 0 ||
                        liveState.slideIndex >= liveState.slides.length - 1
                      }
                      onClick={() => sendCommand({ action: 'next' })}
                      className="rounded-md bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                    >
                      {t.slideNext} ({formatKeyBadge(shortcuts.next)})
                    </button>
                  </div>

                  {/* Output mode buttons: Normal, Black, Clear, Logo */}
                  <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800">
                    {LIVE_OUTPUT_MODES.map((mode) => {
                      const active = liveMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          disabled={!canControlLive}
                          onClick={() => toggleOutputMode(mode)}
                          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                            active
                              ? mode === 'normal'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-amber-600 text-white'
                              : 'text-slate-700 hover:bg-white/70 dark:text-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {t.liveModes[mode]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Next slide cue box (RF-04) */}
                <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="font-semibold text-slate-500 dark:text-slate-400">
                    {t.liveNextSlideLabel}
                    {nextLiveSlide?.sectionLabel ? ` · ${nextLiveSlide.sectionLabel}` : ''}
                  </p>
                  <p className="mt-1 line-clamp-2 whitespace-pre-line text-slate-800 dark:text-slate-200">
                    {nextLiveSlide ? nextLiveSlide.text : t.liveEndOfItemLabel}
                  </p>
                </div>

                {/* Direct live slide jump strip */}
                {liveState && liveState.slides.length > 0 && (
                  <div className="grid max-h-36 grid-cols-2 gap-1.5 overflow-y-auto">
                    {liveState.slides.map((slide, idx) => (
                      <button
                        key={slide.id}
                        type="button"
                        disabled={!canControlLive}
                        onClick={() => sendCommand({ action: 'goto', slideIndex: idx })}
                        className={`rounded border p-2 text-left text-xs transition-colors ${
                          idx === liveState.slideIndex
                            ? 'border-red-500 bg-red-50/70 dark:bg-red-950/40'
                            : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                        }`}
                      >
                        <p className="flex justify-between text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                          <span className="truncate">{slide.sectionLabel ?? ''}</span>
                          <span>#{idx + 1}</span>
                        </p>
                        <p className="mt-1 line-clamp-2 whitespace-pre-line text-slate-800 dark:text-slate-200">
                          {slide.text}
                        </p>
                      </button>
                    ))}
                  </div>
                )}

                {/* Director alert to Stage View monitor */}
                {canControlLive && (
                  <form
                    onSubmit={handleSendStageMessage}
                    className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-800"
                  >
                    <input
                      type="text"
                      maxLength={240}
                      aria-label={t.liveStageMessageLabel}
                      placeholder={t.liveStageMessagePlaceholder}
                      value={stageMessageInput}
                      onChange={(e) => setStageMessageInput(e.target.value)}
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                    />
                    <button
                      type="submit"
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.liveStageMessageSend}
                    </button>
                    {liveState?.stageMessage && (
                      <button
                        type="button"
                        onClick={() => {
                          setStageMessageInput('');
                          sendCommand({ action: 'set_stage_message', stageMessage: '' });
                        }}
                        className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        {t.liveStageMessageClear}
                      </button>
                    )}
                  </form>
                )}
              </div>
            </section>
          </div>

          {/* Configurable Keyboard Shortcuts drawer (RF-04) */}
          {showShortcuts && canControlLive && (
            <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">{t.liveShortcutsHeading}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.liveShortcutsHint}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetShortcuts}
                  className="text-xs text-sky-700 hover:underline dark:text-sky-400"
                >
                  {t.liveShortcutsReset}
                </button>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {(Object.keys(DEFAULT_SHORTCUTS) as Array<keyof ShortcutMap>).map((keyName) => (
                  <div key={keyName} className="space-y-1">
                    <label
                      htmlFor={`shortcut-${keyName}`}
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                    >
                      {t.liveShortcutLabels[keyName]}
                    </label>
                    <input
                      id={`shortcut-${keyName}`}
                      type="text"
                      maxLength={12}
                      value={shortcuts[keyName]}
                      onChange={(e) => updateShortcut(keyName, e.target.value)}
                      className="w-full rounded border border-slate-300 bg-transparent px-2 py-1 font-mono text-xs dark:border-slate-700"
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Connected Displays & Output Launcher (RF-05) */}
          <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">
                  {t.liveDisplaysHeading}{' '}
                  <span className="font-normal text-slate-500 tabular-nums dark:text-slate-400">
                    ({displays.length})
                  </span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {t.liveDisplaysDescription}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <a
                  href={mainDisplayPath}
                  target="_blank"
                  rel="noreferrer"
                  className="whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 font-medium text-white no-underline hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  {t.liveOpenMainDisplay}
                </a>
                <button
                  type="button"
                  onClick={() => void copyDisplayUrl('main')}
                  className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {copiedUrlKind === 'main' ? t.liveUrlCopied : `${t.liveCopyUrl} (${t.main})`}
                </button>
                <a
                  href={stageDisplayPath}
                  target="_blank"
                  rel="noreferrer"
                  className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 font-medium no-underline hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {t.liveOpenStageDisplay}
                </a>
                <button
                  type="button"
                  onClick={() => void copyDisplayUrl('stage')}
                  className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {copiedUrlKind === 'stage' ? t.liveUrlCopied : `${t.liveCopyUrl} (${t.stage})`}
                </button>
                <a
                  href={remoteControlPath}
                  className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 font-medium no-underline hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {t.remoteOpenLink}
                </a>
                <button
                  type="button"
                  onClick={() => void copyDisplayUrl('remote')}
                  className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {copiedUrlKind === 'remote' ? t.remoteCopiedUrl : t.remoteCopyUrl}
                </button>
              </div>
            </div>

            {displays.length === 0 ? (
              <p className="rounded-md border border-dashed border-slate-300 px-3 py-3 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {t.liveNoDisplays}
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {displays.map((dsp) => (
                  <li
                    key={dsp.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{dsp.label}</p>
                      <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {dsp.id} · {dsp.profile === 'stage' ? t.stage : t.main}
                      </p>
                    </div>

                    {canControlLive && (
                      <label className="flex items-center gap-2 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          {t.liveDisplayProfileLabel}
                        </span>
                        <select
                          aria-label={`${t.liveDisplayProfileLabel} ${dsp.label}`}
                          value={dsp.profile}
                          onChange={(e) =>
                            sendCommand({
                              action: 'assign_display_profile',
                              displayId: dsp.id,
                              profile: e.target.value as OutputProfile,
                            })
                          }
                          className="rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                        >
                          <option value="main">{t.main}</option>
                          <option value="stage">{t.stage}</option>
                        </select>
                      </label>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
