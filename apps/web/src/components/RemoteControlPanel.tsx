import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type TouchEvent,
} from 'react';
import type { Socket } from 'socket.io-client';
import {
  LIVE_OUTPUT_MODES,
  generateScheduleItemSlides,
  type ConnectedDisplay,
  type ImageFitMode,
  type LiveCommandAck,
  type LiveCommandPayload,
  type LiveOutputMode,
  type LiveStateSnapshot,
  type PresentationTheme,
  type Schedule,
  type ScheduleItem,
  type UserRole,
} from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import { LaunchQrModal } from './LaunchQrModal';
import { apiFetch } from '../lib/auth-api';
import { listSchedules } from '../lib/schedules-api';
import { listThemes } from '../lib/themes-api';

const IMAGE_FIT_CLASSES: Record<ImageFitMode, string> = {
  contain: 'object-contain',
  cover: 'object-cover',
  fill: 'object-fill',
};

interface RemoteControlPanelProps {
  t: Messages;
  workspaceId: string;
  workspaceName: string;
  allowRemoteControl: boolean;
  userRole: UserRole;
  canControlLive: boolean;
  socket: Socket | null;
}

export function RemoteControlPanel({
  t,
  workspaceId,
  workspaceName,
  allowRemoteControl,
  userRole,
  canControlLive,
  socket,
}: RemoteControlPanelProps) {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [themes, setThemes] = useState<PresentationTheme[]>([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [liveState, setLiveState] = useState<LiveStateSnapshot | null>(null);
  const [displays, setDisplays] = useState<ConnectedDisplay[]>([]);
  const [stageMessageInput, setStageMessageInput] = useState('');
  const [touchLocked, setTouchLocked] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);

  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);

  const remoteBlockedByWorkspace = userRole === 'remote' && !allowRemoteControl;
  const controlsDisabled = !canControlLive || touchLocked || remoteBlockedByWorkspace;

  const selectedSchedule = useMemo(
    () => schedules.find((s) => s.id === selectedScheduleId) ?? null,
    [schedules, selectedScheduleId],
  );

  // Load workspace schedules, themes, and authoritative live state.
  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorText(null);

    async function loadInitial() {
      try {
        const [scheduleRes, themeList, liveRes] = await Promise.all([
          listSchedules({ workspaceId, includeArchived: false }),
          listThemes(workspaceId),
          apiFetch<{ state: LiveStateSnapshot; displays: ConnectedDisplay[] }>(
            `/api/v1/live/state?workspaceId=${encodeURIComponent(workspaceId)}`,
          ),
        ]);
        if (!active) return;
        setSchedules(scheduleRes.schedules);
        setThemes(themeList);
        setLiveState(liveRes.data.state);
        setDisplays(liveRes.data.displays);
        setStageMessageInput(liveRes.data.state.stageMessage);

        const preferredScheduleId =
          liveRes.data.state.scheduleId &&
          scheduleRes.schedules.some((s) => s.id === liveRes.data.state.scheduleId)
            ? liveRes.data.state.scheduleId
            : (scheduleRes.schedules[0]?.id ?? '');
        setSelectedScheduleId(preferredScheduleId);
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

  // Realtime sync over Socket.IO.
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
      if (controlsDisabled || !socket) return;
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
    [controlsDisabled, socket, workspaceId, t.genericError, t.remoteDisabledNotice],
  );

  const sendItemLive = useCallback(
    (item: ScheduleItem) => {
      sendCommand({
        action: 'go_live',
        scheduleId: selectedSchedule?.id ?? null,
        scheduleTitle: selectedSchedule?.title ?? '',
        item,
        slideIndex: 0,
      });
    },
    [sendCommand, selectedSchedule],
  );

  const toggleOutputMode = useCallback(
    (targetMode: LiveOutputMode) => {
      const currentMode = liveState?.outputMode ?? 'normal';
      const nextMode: LiveOutputMode =
        targetMode !== 'normal' && currentMode === targetMode ? 'normal' : targetMode;
      sendCommand({ action: 'set_mode', outputMode: nextMode });
    },
    [liveState?.outputMode, sendCommand],
  );

  const currentItemIndex = useMemo(() => {
    if (!selectedSchedule || !liveState?.itemId) return -1;
    return selectedSchedule.items.findIndex((item) => item.id === liveState.itemId);
  }, [selectedSchedule, liveState?.itemId]);

  const canGoPrevItem = !controlsDisabled && selectedSchedule !== null && currentItemIndex > 0;
  const canGoNextItem =
    !controlsDisabled &&
    selectedSchedule !== null &&
    selectedSchedule.items.length > 0 &&
    (currentItemIndex === -1 || currentItemIndex < selectedSchedule.items.length - 1);

  const handlePrevItem = useCallback(() => {
    if (!selectedSchedule || currentItemIndex <= 0) return;
    const prev = selectedSchedule.items[currentItemIndex - 1];
    if (prev) sendItemLive(prev);
  }, [selectedSchedule, currentItemIndex, sendItemLive]);

  const handleNextItem = useCallback(() => {
    if (!selectedSchedule || selectedSchedule.items.length === 0) return;
    const nextIdx = currentItemIndex === -1 ? 0 : currentItemIndex + 1;
    const next = selectedSchedule.items[nextIdx];
    if (next) sendItemLive(next);
  }, [selectedSchedule, currentItemIndex, sendItemLive]);

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (controlsDisabled || event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (!touch) return;
    swipeStartXRef.current = touch.clientX;
    swipeStartYRef.current = touch.clientY;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (controlsDisabled || swipeStartXRef.current === null || swipeStartYRef.current === null) {
      swipeStartXRef.current = null;
      swipeStartYRef.current = null;
      return;
    }
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - swipeStartXRef.current;
    const dy = touch.clientY - swipeStartYRef.current;
    swipeStartXRef.current = null;
    swipeStartYRef.current = null;

    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) {
        sendCommand({ action: 'next' });
      } else {
        sendCommand({ action: 'prev' });
      }
    }
  }

  function handleSendStageMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendCommand({ action: 'set_stage_message', stageMessage: stageMessageInput });
  }

  const currentLiveSlide = liveState ? (liveState.slides[liveState.slideIndex] ?? null) : null;
  const nextLiveSlide = liveState ? (liveState.slides[liveState.slideIndex + 1] ?? null) : null;
  const liveMode: LiveOutputMode = liveState?.outputMode ?? 'normal';
  const canPrevSlide = !controlsDisabled && !!liveState && liveState.slideIndex > 0;
  const canNextSlide =
    !controlsDisabled &&
    !!liveState &&
    liveState.slides.length > 0 &&
    liveState.slideIndex < liveState.slides.length - 1;

  return (
    <div className="space-y-5">
      {/* Top status bar with touch lock (RNF-06) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{t.remoteHeading}</h2>
          <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {workspaceName} · {displays.length} {t.remoteDisplaysConnected}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="min-h-[44px] rounded-md border border-sky-500/60 bg-sky-500/10 px-3.5 py-2 text-sm font-medium text-sky-800 hover:bg-sky-500/20 dark:text-sky-300"
          >
            {t.qrOpenButtonShort}
          </button>
          {canControlLive && !remoteBlockedByWorkspace && (
            <button
              type="button"
              aria-pressed={touchLocked}
              onClick={() => setTouchLocked((prev) => !prev)}
              className={`min-h-[44px] rounded-md border px-4 py-2 text-sm font-semibold transition-colors ${
                touchLocked
                  ? 'border-amber-500 bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'border-slate-300 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {touchLocked ? t.remoteTouchUnlock : t.remoteTouchLock}
            </button>
          )}
        </div>
      </div>

      {!canControlLive && (
        <p className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          {t.liveReadOnlyNotice}
        </p>
      )}

      {remoteBlockedByWorkspace && (
        <p
          role="alert"
          className="rounded-md border border-amber-400/60 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-800 dark:text-amber-200"
        >
          {t.remoteDisabledNotice}
        </p>
      )}

      {touchLocked && (
        <p className="rounded-md border border-amber-400/60 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-800 dark:text-amber-200">
          {t.remoteLockedNotice}
        </p>
      )}

      {errorText && (
        <p
          role="alert"
          className="rounded-md border border-red-400/50 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
        >
          {errorText}
        </p>
      )}

      {/* Main layout: primary touch controller + secondary schedule/slide rail on tablet/desktop */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Primary Live Deck (mobile-first thumb-zone controls) */}
        <section
          aria-label={t.liveOnAirTitle}
          className="space-y-4 rounded-lg border border-red-500/40 bg-white p-4 dark:border-red-500/40 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wide text-red-600 dark:text-red-400">
                {t.liveOnAirTitle} · {t.liveModes[liveMode]}
              </p>
              <h3 className="truncate text-lg font-semibold">{liveState?.itemTitle || '—'}</h3>
            </div>
            {liveState && liveState.slides.length > 0 && (
              <span className="text-sm font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {liveState.slideIndex + 1} / {liveState.slides.length}
              </span>
            )}
          </div>

          {/* Current live slide preview with swipe navigation */}
          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative flex min-h-[200px] aspect-video w-full select-none flex-col justify-between overflow-hidden rounded-lg border border-slate-800 bg-black p-5 text-white touch-pan-y"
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
              (() => {
                const bgVideoUrl =
                  liveState?.backgroundVideoUrl ??
                  (liveState?.activeTheme?.mainStyle.backgroundType === 'video'
                    ? liveState.activeTheme.mainStyle.backgroundImageUrl
                    : null);
                const bgImageUrl =
                  !bgVideoUrl && liveState?.activeTheme?.mainStyle.backgroundType === 'image'
                    ? liveState.activeTheme.mainStyle.backgroundImageUrl
                    : null;

                if (bgVideoUrl && !currentLiveSlide?.imageUrl) {
                  return (
                    <>
                      <video
                        key={bgVideoUrl}
                        src={bgVideoUrl}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-black"
                        style={{ opacity: liveState?.activeTheme?.mainStyle.overlayOpacity ?? 0.45 }}
                      />
                    </>
                  );
                }

                if (bgImageUrl && !currentLiveSlide?.imageUrl) {
                  return (
                    <>
                      <img
                        src={bgImageUrl}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-black"
                        style={{ opacity: liveState?.activeTheme?.mainStyle.overlayOpacity ?? 0.45 }}
                      />
                    </>
                  );
                }

                return null;
              })()}

            {liveMode === 'normal' && currentLiveSlide?.imageUrl ? (
              <img
                src={currentLiveSlide.imageUrl}
                alt={currentLiveSlide.text || liveState?.itemTitle || ''}
                referrerPolicy="no-referrer"
                className={`absolute inset-0 z-10 h-full w-full ${IMAGE_FIT_CLASSES[currentLiveSlide.imageFit ?? 'contain']}`}
              />
            ) : liveMode === 'normal' && currentLiveSlide?.videoUrl ? (
              <video
                key={`${currentLiveSlide.videoUrl}-${liveState?.videoPlayback?.commandSeq ?? 0}`}
                src={currentLiveSlide.videoUrl}
                autoPlay={liveState?.videoPlayback?.playing ?? true}
                loop={liveState?.videoPlayback?.loop ?? false}
                muted
                playsInline
                className={`absolute inset-0 z-10 h-full w-full ${IMAGE_FIT_CLASSES[currentLiveSlide.imageFit ?? 'contain']}`}
              />
            ) : liveMode === 'normal' && currentLiveSlide?.pdfUrl ? (
              <iframe
                key={`${currentLiveSlide.pdfUrl}#page=${currentLiveSlide.pdfPage ?? 1}`}
                src={`${currentLiveSlide.pdfUrl}#page=${currentLiveSlide.pdfPage ?? 1}&view=Fit&toolbar=0&navpanes=0`}
                title={currentLiveSlide.text || liveState?.itemTitle || 'PDF'}
                className="absolute inset-0 z-10 h-full w-full border-0 bg-white"
              />
            ) : (
              <>
                <div className="relative z-10 flex min-h-[1rem] items-center justify-between text-xs opacity-75">
                  <span>{currentLiveSlide?.sectionLabel ?? ''}</span>
                  <span>{liveState?.itemSubtitle ?? ''}</span>
                </div>

                <div className="relative z-10 flex flex-1 items-center justify-center py-3 text-center">
                  {liveMode === 'black' ? (
                    <p className="text-sm font-medium text-slate-400">{t.liveModes.black}</p>
                  ) : liveMode === 'clear' ? (
                    <p className="text-sm font-medium text-slate-400">{t.liveModes.clear}</p>
                  ) : liveMode === 'logo' ? (
                    liveState?.logoImageUrl ? (
                      <img
                        src={liveState.logoImageUrl}
                        alt={liveState.logoTitle || workspaceName}
                        referrerPolicy="no-referrer"
                        className="max-h-40 max-w-[80%] object-contain drop-shadow"
                      />
                    ) : (
                      <p className="text-2xl font-semibold tracking-tight">
                        {liveState?.logoTitle || workspaceName}
                      </p>
                    )
                  ) : currentLiveSlide ? (
                    <p className="whitespace-pre-line text-xl font-semibold leading-snug sm:text-2xl">
                      {currentLiveSlide.text}
                    </p>
                  ) : (
                    <p className="text-sm opacity-75">{t.liveIdleMessage}</p>
                  )}
                </div>

                <div className="relative z-10 text-center text-[11px] opacity-60">
                  {t.remoteSwipeHint}
                </div>
              </>
            )}
          </div>

          {/* Large touch transport buttons (>= 56px tall in thumb-zone) */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!canPrevSlide}
              onClick={() => sendCommand({ action: 'prev' })}
              className="min-h-[60px] rounded-lg border-2 border-slate-300 bg-slate-50 px-4 py-3 text-base font-semibold text-slate-900 active:scale-[0.99] disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              ← {t.slidePrev}
            </button>
            <button
              type="button"
              disabled={!canNextSlide}
              onClick={() => sendCommand({ action: 'next' })}
              className="min-h-[60px] rounded-lg bg-slate-900 px-4 py-3 text-base font-semibold text-white active:scale-[0.99] disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950"
            >
              {t.slideNext} →
            </button>
          </div>

          {/* Touch video playback controls when a standalone video item is live (RF-11) */}
          {canControlLive &&
            (liveState?.itemKind === 'video' || Boolean(currentLiveSlide?.videoUrl)) && (
              <div className="grid grid-cols-2 gap-2 rounded-md border border-sky-500/40 bg-sky-500/10 p-2.5 sm:grid-cols-4">
                <button
                  type="button"
                  disabled={controlsDisabled}
                  onClick={() =>
                    sendCommand({
                      action: 'control_video',
                      videoControl: liveState?.videoPlayback?.playing ? 'pause' : 'play',
                    })
                  }
                  className="min-h-[44px] rounded bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40"
                >
                  {liveState?.videoPlayback?.playing ? t.liveVideoPause : t.liveVideoPlay}
                </button>
                <button
                  type="button"
                  disabled={controlsDisabled}
                  onClick={() =>
                    sendCommand({
                      action: 'control_video',
                      videoControl: 'restart',
                    })
                  }
                  className="min-h-[44px] rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
                >
                  {t.liveVideoRestart}
                </button>
                <button
                  type="button"
                  disabled={controlsDisabled}
                  onClick={() =>
                    sendCommand({
                      action: 'control_video',
                      videoControl: 'toggle_mute',
                    })
                  }
                  className="min-h-[44px] rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
                >
                  {liveState?.videoPlayback?.muted ? t.liveVideoUnmute : t.liveVideoMute}
                </button>
                <button
                  type="button"
                  disabled={controlsDisabled}
                  onClick={() =>
                    sendCommand({
                      action: 'control_video',
                      videoControl: 'toggle_loop',
                    })
                  }
                  className="min-h-[44px] rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
                >
                  {liveState?.videoPlayback?.loop ? t.liveVideoLoopOn : t.liveVideoLoopOff}
                </button>
              </div>
            )}

          {/* Next slide cue */}
          <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.liveNextSlideLabel}
              {nextLiveSlide?.sectionLabel ? ` · ${nextLiveSlide.sectionLabel}` : ''}
            </p>
            <p className="mt-1 line-clamp-2 whitespace-pre-line text-slate-800 dark:text-slate-200">
              {nextLiveSlide ? nextLiveSlide.text : t.liveEndOfItemLabel}
            </p>
          </div>

          {/* Schedule item quick stepping */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!canGoPrevItem}
              onClick={handlePrevItem}
              className="min-h-[48px] rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              ‹ {t.remotePrevItem}
            </button>
            <button
              type="button"
              disabled={!canGoNextItem}
              onClick={handleNextItem}
              className="min-h-[48px] rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t.remoteNextItem} ›
            </button>
          </div>

          {/* Output modes (>= 44px touch targets) */}
          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.liveModeHeading}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LIVE_OUTPUT_MODES.map((mode) => {
                const active = liveMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => toggleOutputMode(mode)}
                    className={`min-h-[44px] rounded-md border px-3 py-2 text-sm font-medium transition-colors disabled:opacity-40 ${
                      active
                        ? mode === 'normal'
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-amber-600 bg-amber-600 text-white'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t.liveModes[mode]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active theme + Clear Live + Stage Message */}
          <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-[1fr_auto] dark:border-slate-800">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                {t.liveThemeLabel}
              </span>
              <select
                aria-label={t.liveThemeLabel}
                disabled={controlsDisabled}
                value={liveState?.activeTheme?.id ?? ''}
                onChange={(e) =>
                  sendCommand({
                    action: 'set_theme',
                    themeId: e.target.value || null,
                  })
                }
                className="min-h-[44px] w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700"
              >
                <option value="">{t.liveThemeBuiltinDefault}</option>
                {themes.map((th) => (
                  <option key={th.id} value={th.id}>
                    {th.name}
                  </option>
                ))}
              </select>
            </label>

            {liveState?.itemId && (
              <button
                type="button"
                disabled={controlsDisabled}
                onClick={() => sendCommand({ action: 'clear_live' })}
                className="min-h-[44px] self-end rounded-md border border-red-400/60 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-500/10 disabled:opacity-40 dark:text-red-300"
              >
                {t.liveClearLiveButton}
              </button>
            )}
          </div>

          {canControlLive && (
            <form
              onSubmit={handleSendStageMessage}
              className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-800"
            >
              <input
                type="text"
                maxLength={240}
                disabled={controlsDisabled}
                aria-label={t.liveStageMessageLabel}
                placeholder={t.liveStageMessagePlaceholder}
                value={stageMessageInput}
                onChange={(e) => setStageMessageInput(e.target.value)}
                className="min-h-[44px] min-w-0 flex-1 rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700"
              />
              <button
                type="submit"
                disabled={controlsDisabled}
                className="min-h-[44px] rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t.liveStageMessageSend}
              </button>
              {liveState?.stageMessage && (
                <button
                  type="button"
                  disabled={controlsDisabled}
                  onClick={() => {
                    setStageMessageInput('');
                    sendCommand({ action: 'set_stage_message', stageMessage: '' });
                  }}
                  className="min-h-[44px] rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {t.liveStageMessageClear}
                </button>
              )}
            </form>
          )}
        </section>

        {/* Secondary Rail: Schedule selector, tappable items & direct slide list */}
        <aside className="space-y-5">
          <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold">{t.remoteScheduleHeading}</h3>

            {loading ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.loading}</p>
            ) : schedules.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.liveNoSchedules}</p>
            ) : (
              <>
                <select
                  aria-label={t.liveScheduleSelectLabel}
                  value={selectedScheduleId}
                  onChange={(e) => setSelectedScheduleId(e.target.value)}
                  className="min-h-[44px] w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
                >
                  {schedules.map((sch) => (
                    <option key={sch.id} value={sch.id}>
                      {sch.title}
                      {sch.serviceDate ? ` (${sch.serviceDate})` : ''}
                    </option>
                  ))}
                </select>

                {selectedSchedule && selectedSchedule.items.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.scheduleEmptyItems}
                  </p>
                ) : (
                  <ul className="max-h-72 space-y-1.5 overflow-y-auto">
                    {selectedSchedule?.items.map((item, idx) => {
                      const isLive = liveState?.itemId === item.id;
                      const slideCount = generateScheduleItemSlides(item).length;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            disabled={controlsDisabled}
                            onClick={() => sendItemLive(item)}
                            className={`flex min-h-[48px] w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left transition-colors disabled:opacity-50 ${
                              isLive
                                ? 'border-red-500 bg-red-50/70 dark:bg-red-950/40'
                                : 'border-slate-200 hover:bg-slate-100 dark:border-slate-800 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                <span className="mr-1.5 text-xs text-slate-400 tabular-nums">
                                  {idx + 1}.
                                </span>
                                {item.title}
                              </p>
                              <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                {t.scheduleItemKinds[item.kind]} · {slideCount} {t.slideCountLabel}
                              </p>
                            </div>
                            {isLive && (
                              <span className="shrink-0 text-xs font-semibold text-red-600 dark:text-red-400">
                                {t.liveOnAirTitle}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </section>

          {liveState && liveState.slides.length > 0 && (
            <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold">
                {t.remoteSlidesHeading}{' '}
                <span className="font-normal text-slate-500 tabular-nums dark:text-slate-400">
                  ({liveState.slides.length})
                </span>
              </h3>
              <div className="grid max-h-72 grid-cols-1 gap-1.5 overflow-y-auto">
                {liveState.slides.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => sendCommand({ action: 'goto', slideIndex: idx })}
                    className={`min-h-[48px] rounded-md border px-3 py-2 text-left text-sm transition-colors disabled:opacity-50 ${
                      idx === liveState.slideIndex
                        ? 'border-red-500 bg-red-50/70 dark:bg-red-950/40'
                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                    }`}
                  >
                    <p className="flex justify-between text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      <span className="truncate">{slide.sectionLabel ?? ''}</span>
                      <span>#{idx + 1}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-slate-800 dark:text-slate-200">
                      {slide.text}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>

      {qrOpen && (
        <LaunchQrModal
          t={t}
          workspaceId={workspaceId}
          initialTarget="remote"
          onClose={() => setQrOpen(false)}
        />
      )}
    </div>
  );
}
