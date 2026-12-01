import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import type { Socket } from 'socket.io-client';
import {
  AUTOMATION_MODES,
  COUNTDOWN_FORMATS,
  COUNTDOWN_POSITIONS,
  COUNTDOWN_SIZES,
  COUNTDOWN_STYLES,
  DEFAULT_LIVE_AUTOMATION_STATE,
  LIVE_OUTPUT_MODES,
  STT_PROVIDERS,
  biblePassageToScheduleItem,
  countdownToScheduleItem,
  generateScheduleItemSlides,
  isPresentationMimeType,
  isVideoMimeType,
  mediaAssetToScheduleItem,
  songToScheduleItem,
  type AutomationMode,
  type BibleBookSummary,
  type BibleTranslationSummary,
  type ConnectedDisplay,
  type CountdownFormat,
  type CountdownPosition,
  type CountdownSize,
  type CountdownStyle,
  type ImageFitMode,
  type LaunchLinkTarget,
  type LiveCommandAck,
  type LiveCommandPayload,
  type LiveOutputMode,
  type LiveStateSnapshot,
  type MediaAsset,
  type OutputProfile,
  type PresentationTheme,
  type Schedule,
  type ScheduleItem,
  type Song,
  type SttProviderId,
} from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import { LaunchQrModal } from './LaunchQrModal';
import { FileDropZone } from './FileDropZone';
import { apiFetch } from '../lib/auth-api';
import { fetchBiblePassage, listBibleBooks, listBibleTranslations } from '../lib/bible-api';
import { listMediaAssets, uploadMediaAsset } from '../lib/media-api';
import { createSchedule, listSchedules, setScheduleArchived, updateSchedule } from '../lib/schedules-api';
import { listSongs, updateSong } from '../lib/songs-api';
import {
  buildUpdatedFavoriteTags,
  getFavoriteBibleId,
  isSongFavorite,
  setFavoriteBibleId,
} from '../lib/favorites';
import { listThemes } from '../lib/themes-api';
import {
  FONT_FAMILY_STACKS,
  FONT_WEIGHT_VALUES,
  LETTER_SPACING_VALUES,
  VERTICAL_ALIGN_CLASSES,
  formatCountdownSeconds,
  useCountdownDisplay,
} from '../renderer/OutputRenderer';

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
  return songToScheduleItem(song, { itemId: `quick_${song.id}` });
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
  const [qrModalTarget, setQrModalTarget] = useState<LaunchLinkTarget | null>(null);
  const [themes, setThemes] = useState<PresentationTheme[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [bibleTranslations, setBibleTranslations] = useState<BibleTranslationSummary[]>([]);
  const [selectedBibleTranslationId, setSelectedBibleTranslationId] = useState<string>('');
  const [secondaryBibleTranslationIds, setSecondaryBibleTranslationIds] = useState<string[]>([]);
  const [favoriteBibleId, setFavoriteBibleIdState] = useState<string>(() =>
    getFavoriteBibleId(workspaceId),
  );
  const [bibleRefInput, setBibleRefInput] = useState<string>('');
  const [bibleBooks, setBibleBooks] = useState<BibleBookSummary[]>([]);
  const [bibleDropdownOpen, setBibleDropdownOpen] = useState<boolean>(false);
  const [selectedBibleBook, setSelectedBibleBook] = useState<BibleBookSummary | null>(null);
  const [bibleLoading, setBibleLoading] = useState<boolean>(false);
  const [lastBibleItem, setLastBibleItem] = useState<ScheduleItem | null>(null);
  const [libraryTab, setLibraryTab] = useState<'songs' | 'bible' | 'media' | 'countdown'>('songs');
  const [scheduleDragActive, setScheduleDragActive] = useState<boolean>(false);
  const [scheduleDropIndex, setScheduleDropIndex] = useState<number | null>(null);
  const [mediaQuery, setMediaQuery] = useState('');
  const [mediaDropdownOpen, setMediaDropdownOpen] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [onlyFavoriteSongs, setOnlyFavoriteSongs] = useState(false);
  const [quickAddFeedback, setQuickAddFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [songQuery, setSongQuery] = useState('');
  const [songDropdownOpen, setSongDropdownOpen] = useState(false);

  // Preview state is strictly local & independent of Live (RF-04).
  const [previewItem, setPreviewItem] = useState<ScheduleItem | null>(null);
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);

  // Authoritative server Live state & connected displays (RF-05, RF-10, RF-11).
  const [liveState, setLiveState] = useState<LiveStateSnapshot | null>(null);
  const [displays, setDisplays] = useState<ConnectedDisplay[]>([]);
  const [stageMessageInput, setStageMessageInput] = useState('');
  const [copiedUrlKind, setCopiedUrlKind] = useState<
    'main' | 'stage' | 'obs' | 'lyrics' | 'remote' | null
  >(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Countdown & announcement studio controls (RF-11).
  const [countdownMinutes, setCountdownMinutes] = useState<number>(5);
  const [countdownLabel, setCountdownLabel] = useState<string>('');
  const [countdownShowOnMain, setCountdownShowOnMain] = useState<boolean>(true);
  const [countdownShowOnStage, setCountdownShowOnStage] = useState<boolean>(true);
  const [countdownPosition, setCountdownPosition] = useState<CountdownPosition>('top-right');
  const [countdownSize, setCountdownSize] = useState<CountdownSize>('md');
  const [countdownFormat, setCountdownFormat] = useState<CountdownFormat>('mm_ss');
  const [countdownStyle, setCountdownStyle] = useState<CountdownStyle>('card');
  const [announcementText, setAnnouncementText] = useState<string>('');
  const [announcementPosition, setAnnouncementPosition] = useState<'bottom' | 'top'>('bottom');
  const [announcementStyle, setAnnouncementStyle] = useState<'banner' | 'ticker'>('banner');

  // Intelligent slide automation & singing recognition controls (RF-12).
  const [transcriptInput, setTranscriptInput] = useState<string>('');
  const [micListening, setMicListening] = useState<boolean>(false);
  const [micSupported, setMicSupported] = useState<boolean>(true);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Live session audio recording controls (§2.2).
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused' | 'stopped'>('idle');
  const [recSeconds, setRecSeconds] = useState<number>(0);
  const [recDownloadUrl, setRecDownloadUrl] = useState<string | null>(null);
  const [recFilename, setRecFilename] = useState<string>('cuelia-session.wav');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);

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
    const base = onlyFavoriteSongs ? songs.filter((song) => isSongFavorite(song)) : songs;
    const matched = q
      ? base.filter(
        (song) =>
          song.title.toLowerCase().includes(q) ||
          song.author.toLowerCase().includes(q) ||
          song.tags.some((tag) => tag.toLowerCase().includes(q)),
      )
      : base;
    return [...matched].sort((a, b) => Number(isSongFavorite(b)) - Number(isSongFavorite(a)));
  }, [songs, songQuery, onlyFavoriteSongs]);

  const filteredMediaAssets = useMemo(() => {
    const q = mediaQuery.trim().toLowerCase();
    if (!q) return mediaAssets;
    return mediaAssets.filter((asset) => asset.title.toLowerCase().includes(q));
  }, [mediaAssets, mediaQuery]);

  const videoAssets = useMemo(
    () => mediaAssets.filter((a) => isVideoMimeType(a.mimeType)),
    [mediaAssets],
  );

  // Load workspace schedules, songs, and initial live snapshot.
  useEffect(() => {
    let active = true;
    setLoading(true);
    setPreviewItem(null);
    setPreviewSlideIndex(0);
    setErrorText(null);

    async function loadInitial() {
      try {
        const [scheduleRes, songRes, themeRes, mediaRes, bibleRes, liveRes] = await Promise.all([
          listSchedules({ workspaceId, includeArchived: false }),
          listSongs({ workspaceId, includeArchived: false }),
          listThemes(workspaceId),
          listMediaAssets(workspaceId),
          listBibleTranslations(workspaceId),
          apiFetch<{ state: LiveStateSnapshot; displays: ConnectedDisplay[] }>(
            `/api/v1/live/state?workspaceId=${encodeURIComponent(workspaceId)}`,
          ),
        ]);
        if (!active) return;
        setSchedules(scheduleRes.schedules);
        setSongs(songRes.songs);
        setThemes(themeRes);
        setMediaAssets(mediaRes);
        setBibleTranslations(bibleRes);
        const storedFavBible = getFavoriteBibleId(workspaceId);
        setFavoriteBibleIdState(storedFavBible);
        setSelectedBibleTranslationId((current) => {
          if (current && bibleRes.some((tr) => tr.id === current)) return current;
          if (storedFavBible && bibleRes.some((tr) => tr.id === storedFavBible)) return storedFavBible;
          return bibleRes[0]?.id ?? '';
        });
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

  useEffect(() => {
    let active = true;
    setSelectedBibleBook(null);
    if (!selectedBibleTranslationId) {
      setBibleBooks([]);
      return;
    }
    listBibleBooks(selectedBibleTranslationId, workspaceId)
      .then((books) => {
        if (active) setBibleBooks(books);
      })
      .catch(() => {
        if (active) setBibleBooks([]);
      });
    return () => {
      active = false;
    };
  }, [selectedBibleTranslationId, workspaceId]);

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

  const stopMicrophoneListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors.
      }
      recognitionRef.current = null;
    }
    setMicListening(false);
  }, []);

  useEffect(() => {
    return () => {
      stopMicrophoneListening();
    };
  }, [stopMicrophoneListening]);

  function startMicrophoneListening() {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicSupported(false);
      return;
    }
    stopMicrophoneListening();
    try {
      const rec = new SpeechRec();
      rec.lang = liveState?.automation?.language ?? 'it-IT';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        const phrase = event.results[lastIdx]?.[0]?.transcript?.trim() ?? '';
        if (phrase.length >= 3) {
          sendCommand({
            action: 'ingest_transcript',
            transcript: {
              text: phrase,
              final: true,
              provider: 'browser_speech',
            },
          });
        }
      };
      rec.onerror = () => {
        setMicListening(false);
      };
      rec.onend = () => {
        setMicListening(false);
      };
      rec.start();
      recognitionRef.current = rec;
      setMicListening(true);
    } catch {
      setMicListening(false);
    }
  }

  function handleSendTranscript(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = transcriptInput.trim();
    if (!clean) return;
    sendCommand({
      action: 'ingest_transcript',
      transcript: {
        text: clean,
        final: true,
        provider: liveState?.automation?.provider ?? 'manual_feed',
      },
    });
    setTranscriptInput('');
  }

  const mainDisplayPath = `/display/main?workspace=${encodeURIComponent(workspaceId)}`;
  const stageDisplayPath = `/display/stage?workspace=${encodeURIComponent(workspaceId)}`;
  const obsDisplayPath = `/display/obs?workspace=${encodeURIComponent(workspaceId)}`;
  const lyricsDisplayPath = `/display/lyrics?workspace=${encodeURIComponent(workspaceId)}`;
  const remoteControlPath = `/remote?workspace=${encodeURIComponent(workspaceId)}`;

  async function copyDisplayUrl(kind: 'main' | 'stage' | 'obs' | 'lyrics' | 'remote') {
    const path =
      kind === 'main'
        ? mainDisplayPath
        : kind === 'stage'
          ? stageDisplayPath
          : kind === 'obs'
            ? obsDisplayPath
            : kind === 'lyrics'
              ? lyricsDisplayPath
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

  function clearRecTimer() {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
  }

  function createFallbackWavBlob(durationSeconds: number): Blob {
    const sampleRate = 8000;
    const numSamples = Math.max(sampleRate, Math.min(durationSeconds, 10) * sampleRate);
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);
    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i += 1) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);
    return new Blob([buffer], { type: 'audio/wav' });
  }

  async function startAudioRecording() {
    clearRecTimer();
    if (recDownloadUrl) {
      URL.revokeObjectURL(recDownloadUrl);
      setRecDownloadUrl(null);
    }
    recChunksRef.current = [];
    setRecSeconds(0);
    setRecState('recording');

    recTimerRef.current = window.setInterval(() => {
      setRecSeconds((s) => s + 1);
    }, 1000);

    try {
      if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recChunksRef.current.push(ev.data);
          }
        };
        recorder.start(500);
        mediaRecorderRef.current = recorder;
      }
    } catch {
      // Fallback to timer-backed local WAV capture when microphone hardware is absent.
    }
  }

  function pauseOrResumeAudioRecording() {
    if (recState === 'recording') {
      clearRecTimer();
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.pause();
        }
      } catch {
        // Ignore pause errors.
      }
      setRecState('paused');
    } else if (recState === 'paused') {
      recTimerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
          mediaRecorderRef.current.resume();
        }
      } catch {
        // Ignore resume errors.
      }
      setRecState('recording');
    }
  }

  function stopAudioRecording() {
    clearRecTimer();
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // Ignore stop errors.
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    const blob =
      recChunksRef.current.length > 0
        ? new Blob(recChunksRef.current, { type: 'audio/webm' })
        : createFallbackWavBlob(Math.max(1, recSeconds));
    const ext = recChunksRef.current.length > 0 ? 'webm' : 'wav';
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    setRecFilename(`cuelia-live-${stamp}.${ext}`);
    setRecDownloadUrl(URL.createObjectURL(blob));
    setRecState('stopped');
  }

  useEffect(() => {
    return () => {
      if (recTimerRef.current !== null) {
        window.clearInterval(recTimerRef.current);
      }
      if (mediaStreamRef.current) {
        for (const track of mediaStreamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  function formatRecClock(totalSeconds: number): string {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function formatScheduleItemIcon(kind: ScheduleItem['kind']): string {
    switch (kind) {
      case 'song':
        return '♪';
      case 'bible':
        return '📖';
      case 'image':
        return '🖼';
      case 'video':
        return '🎬';
      case 'presentation':
        return '📄';
      case 'countdown':
        return '⏱';
      default:
        return '✎';
    }
  }

  const LIBRARY_DRAG_MIME = 'application/x-cuelia-library-item';
  const SCHEDULE_REORDER_MIME = 'application/x-cuelia-schedule-index';

  function buildCurrentCountdownItem(): ScheduleItem {
    return countdownToScheduleItem({
      durationSeconds: Math.max(10, Math.round(countdownMinutes * 60)),
      label: countdownLabel.trim(),
      showOnMain: countdownShowOnMain,
      showOnStage: countdownShowOnStage,
      position: countdownPosition,
      size: countdownSize,
      format: countdownFormat,
      style: countdownStyle,
    });
  }

  function handleSetLogoImage(logoImageUrl: string | null) {
    if (!canControlLive) return;
    sendCommand({
      action: 'set_logo_image',
      logoImageUrl,
    });
  }

  async function appendItemToSelectedSchedule(item: ScheduleItem, insertAtIndex?: number) {
    if (!canControlLive) return;
    setErrorText(null);
    const itemWithFreshId: ScheduleItem = {
      ...item,
      id: `${item.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    try {
      if (!selectedSchedule) {
        const today = new Date().toISOString().slice(0, 10);
        const created = await createSchedule(workspaceId, {
          title: `Culto ${today}`,
          serviceDate: today,
          notes: '',
          items: [itemWithFreshId],
        });
        setSchedules((prev) => [created, ...prev]);
        setSelectedScheduleId(created.id);
      } else {
        const nextItems = [...selectedSchedule.items];
        if (
          typeof insertAtIndex === 'number' &&
          insertAtIndex >= 0 &&
          insertAtIndex <= nextItems.length
        ) {
          nextItems.splice(insertAtIndex, 0, itemWithFreshId);
        } else {
          nextItems.push(itemWithFreshId);
        }
        const updated = await updateSchedule(
          selectedSchedule.id,
          {
            title: selectedSchedule.title,
            serviceDate: selectedSchedule.serviceDate,
            notes: selectedSchedule.notes,
            items: nextItems,
          },
          selectedSchedule.version,
        );
        setSchedules((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      }
      setPreviewItem(itemWithFreshId);
      setPreviewSlideIndex(0);
      setQuickAddFeedback(t.liveQuickAddedFeedback);
      window.setTimeout(() => setQuickAddFeedback(null), 2000);
    } catch {
      setErrorText(t.genericError);
    }
  }

  async function handleMoveScheduleItem(fromIndex: number, toIndex: number) {
    if (!selectedSchedule || !canControlLive) return;
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= selectedSchedule.items.length ||
      toIndex >= selectedSchedule.items.length
    ) {
      return;
    }
    setErrorText(null);
    const nextItems = [...selectedSchedule.items];
    const [moved] = nextItems.splice(fromIndex, 1);
    if (!moved) return;
    nextItems.splice(toIndex, 0, moved);
    try {
      const updated = await updateSchedule(
        selectedSchedule.id,
        {
          title: selectedSchedule.title,
          serviceDate: selectedSchedule.serviceDate,
          notes: selectedSchedule.notes,
          items: nextItems,
        },
        selectedSchedule.version,
      );
      setSchedules((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch {
      setErrorText(t.genericError);
    }
  }

  function handleScheduleDragOver(event: DragEvent<HTMLElement>, index?: number) {
    if (!canControlLive) return;
    const types = Array.from(event.dataTransfer.types);
    if (!types.includes(LIBRARY_DRAG_MIME) && !types.includes(SCHEDULE_REORDER_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = types.includes(SCHEDULE_REORDER_MIME) ? 'move' : 'copy';
    if (!scheduleDragActive) setScheduleDragActive(true);
    if (typeof index === 'number' && scheduleDropIndex !== index) {
      setScheduleDropIndex(index);
    }
  }

  function handleScheduleDrop(event: DragEvent<HTMLElement>, targetIndex?: number) {
    setScheduleDragActive(false);
    setScheduleDropIndex(null);
    if (!canControlLive) return;
    const reorderRaw = event.dataTransfer.getData(SCHEDULE_REORDER_MIME);
    if (reorderRaw) {
      event.preventDefault();
      event.stopPropagation();
      const fromIndex = Number.parseInt(reorderRaw, 10);
      if (Number.isFinite(fromIndex) && selectedSchedule) {
        const dest =
          typeof targetIndex === 'number'
            ? targetIndex
            : Math.max(0, selectedSchedule.items.length - 1);
        void handleMoveScheduleItem(fromIndex, dest);
      }
      return;
    }
    const itemRaw = event.dataTransfer.getData(LIBRARY_DRAG_MIME);
    if (itemRaw) {
      event.preventDefault();
      event.stopPropagation();
      try {
        const parsed = JSON.parse(itemRaw) as ScheduleItem;
        if (parsed && typeof parsed === 'object' && parsed.title) {
          void appendItemToSelectedSchedule(parsed, targetIndex);
        }
      } catch {
        // Ignore malformed drag payload.
      }
    }
  }

  async function handleCreateEmptySchedule() {
    if (!canControlLive) return;
    setErrorText(null);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const created = await createSchedule(workspaceId, {
        title: `Culto ${today}`,
        serviceDate: today,
        notes: '',
        items: [],
      });
      setSchedules((prev) => [created, ...prev]);
      setSelectedScheduleId(created.id);
    } catch {
      setErrorText(t.genericError);
    }
  }

  async function handleRemoveSelectedSchedule() {
    if (!selectedSchedule || !canControlLive) return;
    setErrorText(null);
    try {
      await setScheduleArchived(selectedSchedule.id, true);
      const remaining = schedules.filter((s) => s.id !== selectedSchedule.id);
      setSchedules(remaining);
      setSelectedScheduleId(remaining[0]?.id ?? '');
      if (remaining[0]?.items[0]) {
        setPreviewItem(remaining[0].items[0]);
      } else {
        setPreviewItem(null);
      }
      setPreviewSlideIndex(0);
    } catch {
      setErrorText(t.genericError);
    }
  }

  async function handleRemoveItemFromSchedule(itemId: string) {
    if (!selectedSchedule || !canControlLive) return;
    setErrorText(null);
    try {
      const nextItems = selectedSchedule.items.filter((it) => it.id !== itemId);
      const updated = await updateSchedule(
        selectedSchedule.id,
        {
          title: selectedSchedule.title,
          serviceDate: selectedSchedule.serviceDate,
          notes: selectedSchedule.notes,
          items: nextItems,
        },
        selectedSchedule.version,
      );
      setSchedules((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      if (previewItem?.id === itemId) {
        setPreviewItem(null);
        setPreviewSlideIndex(0);
      }
    } catch {
      setErrorText(t.genericError);
    }
  }

  async function handleToggleSongFavorite(song: Song) {
    try {
      const updated = await updateSong(
        song.id,
        {
          title: song.title,
          author: song.author,
          language: song.language,
          musicalKey: song.musicalKey,
          copyright: song.copyright,
          ccliNumber: song.ccliNumber,
          notes: song.notes,
          tags: buildUpdatedFavoriteTags(song),
          sections: song.sections,
          defaultOrder: song.defaultOrder,
        },
        song.version,
      );
      setSongs((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch {
      setErrorText(t.genericError);
    }
  }

  function handleToggleFavoriteBible(translationId: string) {
    const next = favoriteBibleId === translationId ? '' : translationId;
    setFavoriteBibleId(workspaceId, next || null);
    setFavoriteBibleIdState(next);
  }

  async function uploadQuickMediaFiles(files: File[]) {
    if (files.length === 0 || !canControlLive) return;
    setUploadingMedia(true);
    setErrorText(null);
    try {
      let lastCreated: MediaAsset | null = null;
      for (const file of files) {
        const dataBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.onerror = () => reject(new Error('FILE_READ_ERROR'));
          reader.readAsDataURL(file);
        });
        const created = await uploadMediaAsset({
          workspaceId,
          title: file.name.replace(/\.[^.]+$/, '') || file.name,
          fileName: file.name,
          dataBase64,
          fitMode: 'contain',
          tags: [],
        });
        setMediaAssets((prev) => [created, ...prev]);
        lastCreated = created;
      }
      if (lastCreated) {
        setPreviewItem(mediaAssetToScheduleItem(lastCreated));
        setPreviewSlideIndex(0);
      }
    } catch {
      setErrorText(t.mediaUploadError);
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handleQuickMediaUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    await uploadQuickMediaFiles(files);
  }

  async function handleSwitchBibleTranslationForTarget(
    target: 'preview' | 'live',
    translationId: string,
  ) {
    if (!translationId) return;
    const rawRef = target === 'live' ? liveState?.itemTitle : previewItem?.title;
    if (!rawRef) return;
    setErrorText(null);
    try {
      const extraIds = secondaryBibleTranslationIds.filter((id) => id && id !== translationId);
      const [passage, ...secondaryResults] = await Promise.all([
        fetchBiblePassage({
          translationId,
          workspaceId,
          ref: rawRef,
        }),
        ...extraIds.map((trId) =>
          fetchBiblePassage({
            translationId: trId,
            workspaceId,
            ref: rawRef,
          }).catch(() => null),
        ),
      ]);
      const secondaryPassages = secondaryResults.filter(
        (res): res is NonNullable<typeof res> => res !== null,
      );
      const item = biblePassageToScheduleItem(passage, { secondaryPassages });
      if (target === 'preview') {
        setPreviewItem(item);
        setPreviewSlideIndex(0);
      } else if (canControlLive && liveState) {
        sendCommand({
          action: 'go_live',
          scheduleId: liveState.scheduleId,
          scheduleTitle: liveState.scheduleTitle,
          item,
          slideIndex: liveState.slideIndex,
        });
      }
    } catch {
      setErrorText(t.bibleNotFoundError);
    }
  }

  async function handleUpdatePreviewSongStyle(patch: {
    themeId?: string | null;
    backgroundVideoId?: string | null;
    backgroundVideoUrl?: string | null;
  }) {
    if (!previewItem || previewItem.kind !== 'song') return;
    const updatedItem: ScheduleItem = { ...previewItem, ...patch };
    setPreviewItem(updatedItem);

    if (selectedSchedule && selectedSchedule.items.some((it) => it.id === previewItem.id)) {
      const nextItems = selectedSchedule.items.map((it) =>
        it.id === previewItem.id ? updatedItem : it,
      );
      try {
        const savedSch = await updateSchedule(
          selectedSchedule.id,
          {
            title: selectedSchedule.title,
            serviceDate: selectedSchedule.serviceDate,
            notes: selectedSchedule.notes,
            items: nextItems,
          },
          selectedSchedule.version,
        );
        setSchedules((prev) => prev.map((s) => (s.id === savedSch.id ? savedSch : s)));
      } catch {
        // Ignore transient schedule update conflict; local preview stays updated.
      }
    }

    if (previewItem.songId) {
      const baseSong = songs.find((s) => s.id === previewItem.songId);
      if (baseSong) {
        try {
          const savedSong = await updateSong(
            baseSong.id,
            {
              title: baseSong.title,
              author: baseSong.author,
              language: baseSong.language,
              musicalKey: baseSong.musicalKey,
              copyright: baseSong.copyright,
              ccliNumber: baseSong.ccliNumber,
              notes: baseSong.notes,
              tags: baseSong.tags,
              sections: baseSong.sections,
              defaultOrder: baseSong.defaultOrder,
              themeId: updatedItem.themeId ?? null,
              backgroundVideoId: updatedItem.backgroundVideoId ?? null,
              backgroundVideoUrl: updatedItem.backgroundVideoUrl ?? null,
              layout: baseSong.layout ?? updatedItem.layout,
            },
            baseSong.version,
          );
          setSongs((prev) => prev.map((s) => (s.id === savedSong.id ? savedSong : s)));
        } catch {
          // Ignore permission/version errors cleanly.
        }
      }
    }
  }

  async function handleQuickBibleLookup(
    event?: FormEvent<HTMLFormElement>,
    addToSchedule = false,
    overrideRef?: string,
    overrideSecondaryIds?: string[],
  ) {
    event?.preventDefault();
    const ref = (overrideRef ?? bibleRefInput).trim();
    if (!ref || !selectedBibleTranslationId) return;
    const extraIds = (overrideSecondaryIds ?? secondaryBibleTranslationIds).filter(
      (id) => id && id !== selectedBibleTranslationId,
    );
    setBibleDropdownOpen(false);
    setBibleLoading(true);
    setErrorText(null);
    try {
      const [passage, ...secondaryResults] = await Promise.all([
        fetchBiblePassage({
          translationId: selectedBibleTranslationId,
          workspaceId,
          ref,
        }),
        ...extraIds.map((trId) =>
          fetchBiblePassage({
            translationId: trId,
            workspaceId,
            ref,
          }).catch(() => null),
        ),
      ]);
      const secondaryPassages = secondaryResults.filter(
        (res): res is NonNullable<typeof res> => res !== null,
      );
      const item = biblePassageToScheduleItem(passage, {
        secondaryPassages,
      });
      setLastBibleItem(item);
      if (addToSchedule) {
        await appendItemToSelectedSchedule(item);
      } else {
        setPreviewItem(item);
        setPreviewSlideIndex(0);
      }
    } catch {
      setErrorText(t.bibleNotFoundError);
    } finally {
      setBibleLoading(false);
    }
  }

  function handleToggleSecondaryBibleTranslation(trId: string) {
    const nextIds = secondaryBibleTranslationIds.includes(trId)
      ? secondaryBibleTranslationIds.filter((id) => id !== trId)
      : [...secondaryBibleTranslationIds, trId];
    setSecondaryBibleTranslationIds(nextIds);
    if (bibleRefInput.trim() && lastBibleItem) {
      void handleQuickBibleLookup(undefined, false, bibleRefInput.trim(), nextIds);
    }
  }

  const liveCountdown = useCountdownDisplay(liveState?.countdown);
  const currentLiveSlide = liveState ? (liveState.slides[liveState.slideIndex] ?? null) : null;
  const currentPreviewSlide = previewSlides[previewSlideIndex] ?? null;
  const liveMode: LiveOutputMode = liveState?.outputMode ?? 'normal';

  const matchingBibleBooks = useMemo(() => {
    const q = bibleRefInput.trim().toLowerCase();
    if (!q) return bibleBooks.slice(0, 12);
    const scored: Array<{ book: BibleBookSummary; rank: number }> = [];
    for (const b of bibleBooks) {
      const nameL = b.name.toLowerCase();
      const idL = b.id.toLowerCase();
      const aliasesL = b.aliases.map((a) => a.toLowerCase());
      let rank = 99;
      if (nameL === q || idL === q || aliasesL.includes(q)) rank = 0;
      else if (nameL.startsWith(q)) rank = 1;
      else if (aliasesL.some((a) => a.startsWith(q))) rank = 2;
      else if (nameL.includes(q) || idL.includes(q) || aliasesL.some((a) => a.includes(q))) rank = 3;
      if (rank < 99) scored.push({ book: b, rank });
    }
    scored.sort((a, b) => a.rank - b.rank || a.book.name.length - b.book.name.length);
    return scored.slice(0, 12).map((entry) => entry.book);
  }, [bibleBooks, bibleRefInput]);

  function renderCanvasCountdownBadge(opts: {
    formatted: string;
    label?: string;
    position?: CountdownPosition;
    size?: CountdownSize;
    styleVariant?: CountdownStyle;
    expired?: boolean;
  }) {
    const posClasses: Record<CountdownPosition, string> = {
      'top-right': 'top-3 right-3 items-end',
      'top-left': 'top-3 left-3 items-start',
      'bottom-right': 'bottom-3 right-3 items-end',
      'bottom-left': 'bottom-3 left-3 items-start',
      center: 'inset-0 items-center justify-center',
    };
    const sizeClasses: Record<CountdownSize, string> = {
      sm: 'text-sm',
      md: 'text-lg',
      lg: 'text-2xl',
      xl: 'text-3xl',
    };
    const styleClasses: Record<CountdownStyle, string> = {
      card: 'rounded-lg border border-white/15 bg-slate-950/85 px-3 py-1.5 text-white shadow-lg backdrop-blur-sm',
      minimal: 'px-1 py-0.5 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]',
      pill: 'rounded-full border border-white/25 bg-black/80 px-4 py-1 text-white shadow-lg',
      banner: 'rounded-none border-y border-white/25 bg-slate-950/90 px-4 py-1.5 text-white shadow-lg',
    };
    const pos = opts.position ?? 'top-right';
    const sz = opts.size ?? 'md';
    const st = opts.styleVariant ?? 'card';
    return (
      <div className={`pointer-events-none absolute z-25 flex flex-col ${posClasses[pos]}`}>
        <div className={`flex flex-col items-center ${styleClasses[st]}`}>
          {opts.label && (
            <span className="text-[9px] font-semibold tracking-wider uppercase opacity-80">
              {opts.label}
            </span>
          )}
          <span
            className={`font-mono font-bold tabular-nums ${sizeClasses[sz]} ${opts.expired ? 'text-red-400' : 'text-sky-300'}`}
          >
            {opts.formatted}
          </span>
        </div>
      </div>
    );
  }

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

      {/* Quelea-style 3-column control room: Order of Service + Library | Preview | Live */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[300px_minmax(0,1fr)_minmax(0,1fr)]">
        {/* Column 1: Order of Service (top) + Tabbed Library (bottom) */}
        <aside className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          {/* Top pane: Order of Service / Schedule */}
          <div
            onDragOver={(e) => handleScheduleDragOver(e)}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
              setScheduleDragActive(false);
              setScheduleDropIndex(null);
            }}
            onDrop={(e) => handleScheduleDrop(e)}
            className={`space-y-2 rounded-md transition-colors ${
              scheduleDragActive ? 'ring-2 ring-sky-500/60 bg-sky-500/5 p-1 -m-1' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="live-schedule-select" className="text-xs font-semibold">
                {t.liveOrderOfServiceHeading}
              </label>
              <div className="flex items-center gap-1.5">
                {selectedSchedule && (
                  <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {selectedSchedule.items.length}
                  </span>
                )}
                {canControlLive && (
                  <button
                    type="button"
                    onClick={() => void handleCreateEmptySchedule()}
                    className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {t.liveCreateScheduleButton}
                  </button>
                )}
              </div>
            </div>
            {loading ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.loading}</p>
            ) : schedules.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.liveNoSchedules}</p>
            ) : (
              <div className="flex items-center gap-1.5">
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
                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs font-medium dark:border-slate-700"
                >
                  <option value="">{t.liveNoScheduleSelectedOption}</option>
                  {schedules.map((sch) => (
                    <option key={sch.id} value={sch.id}>
                      {sch.title}
                      {sch.serviceDate ? ` (${sch.serviceDate})` : ''}
                    </option>
                  ))}
                </select>
                {canControlLive && selectedSchedule && (
                  <button
                    type="button"
                    title={t.liveRemoveScheduleButton}
                    aria-label={t.liveRemoveScheduleButton}
                    onClick={() => void handleRemoveSelectedSchedule()}
                    className="shrink-0 rounded-md border border-red-400/50 px-2 py-1.5 text-xs text-red-700 hover:bg-red-500/10 dark:text-red-300"
                  >
                    🗑
                  </button>
                )}
              </div>
            )}

            {selectedSchedule && (
              <div className="max-h-[250px] overflow-y-auto rounded-md border border-slate-200 bg-slate-50/70 p-1 dark:border-slate-800 dark:bg-slate-950/50">
                {selectedSchedule.items.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-slate-500 dark:text-slate-400">
                    {t.scheduleEmptyItems}
                  </p>
                ) : (
                  <ul className="space-y-0.5">
                    {selectedSchedule.items.map((item, idx) => {
                      const isPreviewed = previewItem?.id === item.id;
                      const isLive = liveState?.itemId === item.id;
                      const slideCount = generateScheduleItemSlides(item).length;
                      const isDropTarget = scheduleDropIndex === idx;
                      return (
                        <li
                          key={item.id}
                          draggable={canControlLive}
                          onDragStart={(e) => {
                            if (!canControlLive) return;
                            e.dataTransfer.setData(SCHEDULE_REORDER_MIME, String(idx));
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragOver={(e) => handleScheduleDragOver(e, idx)}
                          onDrop={(e) => handleScheduleDrop(e, idx)}
                          className={`flex items-center gap-0.5 rounded ${
                            isDropTarget ? 'border-t-2 border-sky-500' : ''
                          }`}
                        >
                          {canControlLive && (
                            <span
                              aria-hidden="true"
                              title="⋮⋮"
                              className="cursor-grab px-0.5 text-[11px] text-slate-400 select-none active:cursor-grabbing"
                            >
                              ⋮⋮
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewItem(item);
                              setPreviewSlideIndex(0);
                            }}
                            onDoubleClick={() => {
                              if (!canControlLive) return;
                              sendCommand({
                                action: 'go_live',
                                scheduleId: selectedSchedule.id,
                                scheduleTitle: selectedSchedule.title,
                                item,
                                slideIndex: 0,
                              });
                            }}
                            className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded px-1.5 py-1.5 text-left transition-colors ${isPreviewed
                              ? 'bg-sky-100 text-sky-950 dark:bg-sky-900/50 dark:text-sky-100'
                              : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
                              }`}
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className="shrink-0 text-xs text-slate-500 dark:text-slate-400"
                              >
                                {formatScheduleItemIcon(item.kind)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium">
                                  <span className="mr-1 text-[11px] text-slate-400 tabular-nums">
                                    {idx + 1}.
                                  </span>
                                  {item.title}
                                </p>
                                <p className="truncate text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                                  {item.subtitle || t.scheduleItemKinds[item.kind]} · {slideCount}{' '}
                                  {t.slideCountLabel}
                                </p>
                              </div>
                            </div>
                            {isLive && (
                              <span className="shrink-0 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                LIVE
                              </span>
                            )}
                          </button>
                          {canControlLive && (
                            <div className="flex shrink-0 items-center">
                              <button
                                type="button"
                                disabled={idx === 0}
                                title={t.liveMoveUpItem}
                                aria-label={`${t.liveMoveUpItem}: ${item.title}`}
                                onClick={() => void handleMoveScheduleItem(idx, idx - 1)}
                                className="rounded px-1 py-1 text-[11px] text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-25 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                disabled={idx === selectedSchedule.items.length - 1}
                                title={t.liveMoveDownItem}
                                aria-label={`${t.liveMoveDownItem}: ${item.title}`}
                                onClick={() => void handleMoveScheduleItem(idx, idx + 1)}
                                className="rounded px-1 py-1 text-[11px] text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-25 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                title={t.liveRemoveScheduleItemButton}
                                aria-label={`${t.liveRemoveScheduleItemButton}: ${item.title}`}
                                onClick={() => void handleRemoveItemFromSchedule(item.id)}
                                className="rounded px-1 py-1 text-xs text-slate-400 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                              >
                                ×
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Bottom pane: Quelea-style Tabbed Library (Songs | Bibles | Images) */}
          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap border-b border-slate-200 text-xs dark:border-slate-800">
              {(
                [
                  ['songs', t.liveLibraryTabSongs],
                  ['bible', t.liveLibraryTabBible],
                  ['media', t.liveLibraryTabImages],
                  ['countdown', t.liveLibraryTabCountdown],
                ] as const
              ).map(([tabId, label]) => {
                const active = libraryTab === tabId;
                return (
                  <button
                    key={tabId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLibraryTab(tabId)}
                    className={`-mb-px border-b-2 px-3 py-1.5 font-medium transition-colors ${active
                      ? 'border-sky-600 text-sky-700 dark:border-sky-400 dark:text-sky-300'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {libraryTab === 'songs' && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <div className="relative min-w-0 flex-1">
                    <input
                      type="search"
                      aria-label={t.liveQuickSongsPlaceholder}
                      placeholder={t.liveQuickSongsPlaceholder}
                      value={songQuery}
                      onFocus={() => {
                        if (songQuery.trim()) setSongDropdownOpen(true);
                      }}
                      onBlur={() => {
                        window.setTimeout(() => setSongDropdownOpen(false), 150);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSongQuery(val);
                        setSongDropdownOpen(val.trim().length > 0);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                    />
                    {songDropdownOpen && songQuery.trim().length > 0 && filteredSongs.length > 0 && (
                      <ul
                        role="listbox"
                        className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-slate-300 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                      >
                        {filteredSongs.slice(0, 8).map((song) => (
                          <li key={song.id}>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setPreviewItem(songToQuickScheduleItem(song));
                                setPreviewSlideIndex(0);
                                setSongDropdownOpen(false);
                              }}
                              className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <span className="truncate font-medium">♪ {song.title}</span>
                              {song.musicalKey && (
                                <span className="shrink-0 text-[10px] text-slate-500">
                                  {song.musicalKey}
                                </span>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-pressed={onlyFavoriteSongs}
                    onClick={() => setOnlyFavoriteSongs((v) => !v)}
                    className={`shrink-0 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${onlyFavoriteSongs
                      ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
                      }`}
                  >
                    {t.favoriteOnlyFilter}
                  </button>
                </div>
                {quickAddFeedback && (
                  <p role="status" className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    {quickAddFeedback}
                  </p>
                )}
                <ul className="max-h-[240px] space-y-0.5 overflow-y-auto rounded-md border border-slate-200 bg-slate-50/70 p-1 dark:border-slate-800 dark:bg-slate-950/50">
                  {filteredSongs.map((song) => {
                    const fav = isSongFavorite(song);
                    return (
                      <li
                        key={song.id}
                        draggable={canControlLive}
                        onDragStart={(e) => {
                          if (!canControlLive) return;
                          e.dataTransfer.setData(
                            LIBRARY_DRAG_MIME,
                            JSON.stringify(songToQuickScheduleItem(song)),
                          );
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        className="flex items-center gap-1"
                      >
                        <button
                          type="button"
                          title={t.favoriteToggleLabel}
                          aria-label={`${t.favoriteToggleLabel}: ${song.title}`}
                          aria-pressed={fav}
                          onClick={() => void handleToggleSongFavorite(song)}
                          className={`shrink-0 rounded px-1 py-0.5 text-xs ${fav
                            ? 'text-amber-500'
                            : 'text-slate-300 hover:text-amber-500 dark:text-slate-600'
                            }`}
                        >
                          {fav ? '★' : '☆'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewItem(songToQuickScheduleItem(song));
                            setPreviewSlideIndex(0);
                          }}
                          onDoubleClick={() => {
                            if (!canControlLive) return;
                            sendCommand({
                              action: 'go_live',
                              item: songToQuickScheduleItem(song),
                              slideIndex: 0,
                            });
                          }}
                          className="flex min-w-0 flex-1 items-baseline justify-between gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-slate-200/70 dark:hover:bg-slate-800"
                        >
                          <span className="truncate font-medium">
                            <span aria-hidden="true" className="mr-1 text-slate-400">
                              ♪
                            </span>
                            {song.title}
                          </span>
                          {song.musicalKey && (
                            <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                              {song.musicalKey}
                            </span>
                          )}
                        </button>
                        {canControlLive && (
                          <button
                            type="button"
                            title={t.liveQuickAddToSchedule}
                            aria-label={`${t.liveQuickAddToSchedule}: ${song.title}`}
                            onClick={() => void appendItemToSelectedSchedule(songToQuickScheduleItem(song))}
                            className="shrink-0 rounded border border-slate-300 px-1.5 py-0.5 text-[11px] font-semibold hover:bg-slate-200 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            +
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {libraryTab === 'bible' && (
              <form onSubmit={(e) => void handleQuickBibleLookup(e, false)} className="space-y-2">
                {bibleTranslations.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={t.navBible}
                      value={selectedBibleTranslationId}
                      onChange={(e) => setSelectedBibleTranslationId(e.target.value)}
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-transparent px-2 py-1.5 text-xs dark:border-slate-700"
                    >
                      {bibleTranslations.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {favoriteBibleId === tr.id ? '★ ' : ''}
                          {tr.code} · {tr.name} [{tr.language.toUpperCase()}]
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      title={t.bibleFavoriteToggleLabel}
                      aria-label={t.bibleFavoriteToggleLabel}
                      aria-pressed={favoriteBibleId === selectedBibleTranslationId}
                      onClick={() => handleToggleFavoriteBible(selectedBibleTranslationId)}
                      className={`shrink-0 rounded-md border px-2 py-1 text-xs ${favoriteBibleId === selectedBibleTranslationId
                        ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'border-slate-300 text-slate-400 hover:text-amber-500 dark:border-slate-700'
                        }`}
                    >
                      {favoriteBibleId === selectedBibleTranslationId ? '★' : '☆'}
                    </button>
                  </div>
                )}
                {bibleTranslations.length > 1 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t.bibleExtraTranslationsLabel}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {bibleTranslations
                        .filter((tr) => tr.id !== selectedBibleTranslationId)
                        .map((tr) => {
                          const active = secondaryBibleTranslationIds.includes(tr.id);
                          return (
                            <button
                              key={tr.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => handleToggleSecondaryBibleTranslation(tr.id)}
                              className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                active
                                  ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                  : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {tr.code} [{tr.language.toUpperCase()}]
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
                {quickAddFeedback && (
                  <p role="status" className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    {quickAddFeedback}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <div className="relative min-w-0 flex-1">
                    <input
                      type="text"
                      aria-label={t.liveQuickBiblePlaceholder}
                      placeholder={t.liveQuickBiblePlaceholder}
                      value={bibleRefInput}
                      onFocus={() => setBibleDropdownOpen(true)}
                      onBlur={() => {
                        window.setTimeout(() => setBibleDropdownOpen(false), 150);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBibleRefInput(val);
                        if (
                          selectedBibleBook &&
                          !val.toLowerCase().startsWith(selectedBibleBook.name.toLowerCase())
                        ) {
                          setSelectedBibleBook(null);
                        }
                        setBibleDropdownOpen(true);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                    />
                    {bibleDropdownOpen && bibleBooks.length > 0 && (
                      <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-slate-300 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                        {selectedBibleBook ? (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between border-b border-slate-200 pb-1 text-[11px] font-semibold dark:border-slate-700">
                              <span>{selectedBibleBook.name}</span>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setSelectedBibleBook(null)}
                                className="text-sky-600 hover:underline dark:text-sky-400"
                              >
                                ←
                              </button>
                            </div>
                            <div className="grid grid-cols-6 gap-1">
                              {selectedBibleBook.chapters.map((ch) => (
                                <button
                                  key={ch}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    const nextRef = `${selectedBibleBook.name} ${ch}`;
                                    setBibleRefInput(nextRef);
                                    void handleQuickBibleLookup(undefined, false, nextRef);
                                  }}
                                  className="rounded border border-slate-200 py-1 text-center text-[11px] font-medium hover:bg-sky-500/15 dark:border-slate-700"
                                >
                                  {ch}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <ul role="listbox" className="space-y-0.5">
                            {matchingBibleBooks.map((book) => (
                              <li key={book.id}>
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    setSelectedBibleBook(book);
                                    setBibleRefInput(`${book.name} ${book.chapters[0] ?? 1}`);
                                  }}
                                  className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <span className="truncate font-medium">{book.name}</span>
                                  <span className="shrink-0 text-[10px] text-slate-500">
                                    {book.chapters.length} cap.
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={bibleLoading || !selectedBibleTranslationId}
                    className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                  >
                    {t.liveQuickBibleLookup}
                  </button>
                  {canControlLive && (
                    <button
                      type="button"
                      disabled={bibleLoading || !selectedBibleTranslationId || !bibleRefInput.trim()}
                      onClick={() => void handleQuickBibleLookup(undefined, true)}
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.liveQuickAddToSchedule}
                    </button>
                  )}
                </div>
                {lastBibleItem && (
                  <div
                    draggable={canControlLive}
                    onDragStart={(e) => {
                      if (!canControlLive) return;
                      e.dataTransfer.setData(LIBRARY_DRAG_MIME, JSON.stringify(lastBibleItem));
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className="flex items-center justify-between gap-2 rounded-md border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-xs cursor-grab active:cursor-grabbing"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">📖 {lastBibleItem.title}</p>
                      <p className="truncate text-[10px] text-slate-600 dark:text-slate-300">
                        {t.liveQuickBibleDragHint}
                      </p>
                    </div>
                    {canControlLive && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewItem(lastBibleItem);
                            setPreviewSlideIndex(0);
                          }}
                          className="rounded border border-slate-300 bg-white/80 px-1.5 py-0.5 text-[11px] font-medium hover:bg-white dark:border-slate-700 dark:bg-slate-900"
                        >
                          {t.livePreviewTitle}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            sendCommand({
                              action: 'go_live',
                              item: lastBibleItem,
                              slideIndex: 0,
                            })
                          }
                          className="rounded bg-emerald-600 px-1.5 py-0.5 text-[11px] font-medium text-white hover:bg-emerald-500"
                        >
                          {t.liveCountdownLaunchLive}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </form>
            )}

            {libraryTab === 'media' && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <div className="relative min-w-0 flex-1">
                    <input
                      type="search"
                      aria-label={t.liveQuickImagesPlaceholder}
                      placeholder={t.liveQuickImagesPlaceholder}
                      value={mediaQuery}
                      onFocus={() => {
                        if (mediaQuery.trim()) setMediaDropdownOpen(true);
                      }}
                      onBlur={() => {
                        window.setTimeout(() => setMediaDropdownOpen(false), 150);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMediaQuery(val);
                        setMediaDropdownOpen(val.trim().length > 0);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                    />
                    {mediaDropdownOpen &&
                      mediaQuery.trim().length > 0 &&
                      filteredMediaAssets.length > 0 && (
                        <ul
                          role="listbox"
                          className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-slate-300 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                        >
                          {filteredMediaAssets.slice(0, 8).map((asset) => (
                            <li key={asset.id}>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setPreviewItem(mediaAssetToScheduleItem(asset));
                                  setPreviewSlideIndex(0);
                                  setMediaDropdownOpen(false);
                                }}
                                className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <span className="truncate font-medium">{asset.title}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                  </div>
                </div>
                {canControlLive && (
                  <FileDropZone
                    hint={t.dropFilesHint}
                    disabled={uploadingMedia}
                    onFiles={(files) => void uploadQuickMediaFiles(files)}
                    className="p-2"
                  >
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">
                      <span>{uploadingMedia ? t.liveUploadingMedia : t.liveUploadMediaButton}</span>
                      <input
                        type="file"
                        multiple
                        disabled={uploadingMedia}
                        accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,application/pdf,.ppt,.pptx,.pps,.ppsx,.odp"
                        onChange={(e) => void handleQuickMediaUpload(e)}
                        className="sr-only"
                      />
                    </label>
                  </FileDropZone>
                )}
                {quickAddFeedback && (
                  <p role="status" className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    {quickAddFeedback}
                  </p>
                )}
                {filteredMediaAssets.length === 0 ? (
                  <p className="rounded-md border border-dashed border-slate-300 px-2.5 py-3 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    {t.liveQuickImagesEmpty}
                  </p>
                ) : (
                  <ul className="max-h-[240px] space-y-0.5 overflow-y-auto rounded-md border border-slate-200 bg-slate-50/70 p-1 dark:border-slate-800 dark:bg-slate-950/50">
                    {filteredMediaAssets.map((asset) => {
                      const isImageAsset =
                        !isVideoMimeType(asset.mimeType) && !isPresentationMimeType(asset.mimeType);
                      const isActiveLogo = isImageAsset && liveState?.logoImageUrl === asset.url;
                      return (
                        <li
                          key={asset.id}
                          draggable={canControlLive}
                          onDragStart={(e) => {
                            if (!canControlLive) return;
                            e.dataTransfer.setData(
                              LIBRARY_DRAG_MIME,
                              JSON.stringify(mediaAssetToScheduleItem(asset)),
                            );
                            e.dataTransfer.effectAllowed = 'copy';
                          }}
                          className="flex items-center gap-1"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewItem(mediaAssetToScheduleItem(asset));
                              setPreviewSlideIndex(0);
                            }}
                            onDoubleClick={() => {
                              if (!canControlLive) return;
                              sendCommand({
                                action: 'go_live',
                                item: mediaAssetToScheduleItem(asset),
                                slideIndex: 0,
                              });
                            }}
                            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs hover:bg-slate-200/70 dark:hover:bg-slate-800"
                          >
                            <span className="truncate font-medium">
                              <span aria-hidden="true" className="mr-1.5">
                                {isVideoMimeType(asset.mimeType)
                                  ? '🎬'
                                  : isPresentationMimeType(asset.mimeType)
                                    ? '📄'
                                    : '🖼'}
                              </span>
                              {asset.title}
                            </span>
                          </button>
                          {canControlLive && isImageAsset && (
                            <button
                              type="button"
                              title={isActiveLogo ? t.mediaClearLogoButton : t.mediaSetAsLogoButton}
                              aria-label={`${isActiveLogo ? t.mediaClearLogoButton : t.mediaSetAsLogoButton}: ${asset.title}`}
                              onClick={() => handleSetLogoImage(isActiveLogo ? null : asset.url)}
                              className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                isActiveLogo
                                  ? 'border-sky-500 bg-sky-500/20 text-sky-700 dark:text-sky-300'
                                  : 'border-slate-300 text-slate-600 hover:bg-slate-200 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                              }`}
                            >
                              {isActiveLogo ? 'Logo ★' : 'Logo'}
                            </button>
                          )}
                          {canControlLive && (
                            <button
                              type="button"
                              title={t.liveQuickAddToSchedule}
                              aria-label={`${t.liveQuickAddToSchedule}: ${asset.title}`}
                              onClick={() =>
                                void appendItemToSelectedSchedule(mediaAssetToScheduleItem(asset))
                              }
                              className="shrink-0 rounded border border-slate-300 px-1.5 py-0.5 text-[11px] font-semibold hover:bg-slate-200 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              +
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {libraryTab === 'countdown' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1 text-xs">
                  {[1, 3, 5, 10, 15].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setCountdownMinutes(mins)}
                      className={`rounded border px-2 py-1 font-medium tabular-nums ${
                        countdownMinutes === mins
                          ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={180}
                    aria-label={t.liveCountdownDurationLabel}
                    value={countdownMinutes}
                    onChange={(e) =>
                      setCountdownMinutes(Math.min(180, Math.max(1, Number(e.target.value) || 1)))
                    }
                    className="ml-auto w-14 rounded border border-slate-300 bg-transparent px-1.5 py-1 text-xs tabular-nums dark:border-slate-700"
                  />
                </div>
                <input
                  type="text"
                  maxLength={80}
                  aria-label={t.liveCountdownLabelPlaceholder}
                  placeholder={t.liveCountdownLabelPlaceholder}
                  value={countdownLabel}
                  onChange={(e) => setCountdownLabel(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                />
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <select
                    aria-label={t.liveCountdownPositionLabel}
                    value={countdownPosition}
                    onChange={(e) => setCountdownPosition(e.target.value as CountdownPosition)}
                    className="rounded border border-slate-300 bg-transparent px-1.5 py-1 dark:border-slate-700"
                  >
                    {COUNTDOWN_POSITIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {t.liveCountdownPositions[pos]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={t.liveCountdownSizeLabel}
                    value={countdownSize}
                    onChange={(e) => setCountdownSize(e.target.value as CountdownSize)}
                    className="rounded border border-slate-300 bg-transparent px-1.5 py-1 dark:border-slate-700"
                  >
                    {COUNTDOWN_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {t.liveCountdownSizes[sz]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={t.liveCountdownFormatLabel}
                    value={countdownFormat}
                    onChange={(e) => setCountdownFormat(e.target.value as CountdownFormat)}
                    className="rounded border border-slate-300 bg-transparent px-1.5 py-1 dark:border-slate-700"
                  >
                    {COUNTDOWN_FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {t.liveCountdownFormats[fmt]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={t.liveCountdownStyleLabel}
                    value={countdownStyle}
                    onChange={(e) => setCountdownStyle(e.target.value as CountdownStyle)}
                    className="rounded border border-slate-300 bg-transparent px-1.5 py-1 dark:border-slate-700"
                  >
                    {COUNTDOWN_STYLES.map((st) => (
                      <option key={st} value={st}>
                        {t.liveCountdownStyles[st]}
                      </option>
                    ))}
                  </select>
                </div>
                <div
                  draggable={canControlLive}
                  onDragStart={(e) => {
                    if (!canControlLive) return;
                    e.dataTransfer.setData(
                      LIBRARY_DRAG_MIME,
                      JSON.stringify(buildCurrentCountdownItem()),
                    );
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className="flex flex-wrap items-center justify-between gap-1.5 rounded-md border border-dashed border-sky-500/50 bg-sky-500/5 px-2.5 py-2 text-xs cursor-grab active:cursor-grabbing"
                >
                  <span className="font-medium tabular-nums">
                    ⏱{' '}
                    {formatCountdownSeconds(countdownMinutes * 60, countdownFormat)}
                    {countdownLabel.trim() ? ` · ${countdownLabel.trim()}` : ''}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {t.liveCountdownDragHint}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewItem(buildCurrentCountdownItem());
                      setPreviewSlideIndex(0);
                    }}
                    className="rounded border border-slate-300 px-2 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {t.livePreviewTitle}
                  </button>
                  {canControlLive && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          sendCommand({
                            action: 'go_live',
                            item: buildCurrentCountdownItem(),
                            slideIndex: 0,
                          })
                        }
                        className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500"
                      >
                        {t.liveCountdownLaunchLive}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void appendItemToSelectedSchedule(buildCurrentCountdownItem())
                        }
                        className="rounded border border-slate-300 px-2 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        +
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Column 2: PREVIEW (Quelea-style: slide list on top, 16:9 canvas below) */}
        <section
          aria-label={t.livePreviewTitle}
          className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-wide text-sky-700 uppercase dark:text-sky-400">
                  {t.livePreviewTitle}
                </p>
                <h3 className="truncate text-sm font-semibold">
                  {previewItem?.title || '—'}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {canControlLive && previewItem?.kind === 'song' && (
                  <>
                    <select
                      aria-label={t.scheduleItemThemeLabel}
                      value={previewItem.themeId ?? ''}
                      onChange={(e) =>
                        void handleUpdatePreviewSongStyle({ themeId: e.target.value || null })
                      }
                      className="max-w-[125px] rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                    >
                      <option value="">{t.scheduleItemThemeDefault}</option>
                      {themes.map((th) => (
                        <option key={th.id} value={th.id}>
                          {th.name}
                        </option>
                      ))}
                    </select>
                    {videoAssets.length > 0 && (
                      <select
                        aria-label={t.scheduleItemBgVideoLabel}
                        value={previewItem.backgroundVideoId ?? ''}
                        onChange={(e) => {
                          const nextId = e.target.value || null;
                          const asset = nextId ? videoAssets.find((v) => v.id === nextId) : null;
                          void handleUpdatePreviewSongStyle({
                            backgroundVideoId: nextId,
                            backgroundVideoUrl: asset?.url ?? null,
                          });
                        }}
                        className="max-w-[125px] rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                      >
                        <option value="">{t.scheduleItemBgVideoNone}</option>
                        {videoAssets.map((vid) => (
                          <option key={vid.id} value={vid.id}>
                            🎬 {vid.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </>
                )}
                {previewItem?.kind === 'bible' && bibleTranslations.length > 1 && (
                  <select
                    aria-label={t.bibleSwitchProjectionLabel}
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        void handleSwitchBibleTranslationForTarget('preview', e.target.value);
                      }
                    }}
                    className="max-w-[130px] rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                  >
                    <option value="">{t.bibleSwitchProjectionLabel}…</option>
                    {bibleTranslations.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.code} — {tr.name}
                      </option>
                    ))}
                  </select>
                )}
                {previewItem && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewItem(null);
                      setPreviewSlideIndex(0);
                    }}
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {t.liveClearPreviewButton}
                  </button>
                )}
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
            </div>

            {/* Quelea-style vertical slide/verse list */}
            <div className="h-[260px] overflow-y-auto rounded-md border border-slate-200 bg-slate-50/70 p-1.5 dark:border-slate-800 dark:bg-slate-950/50">
              {previewSlides.length === 0 ? (
                <div className="flex h-full items-center justify-center px-3 text-center text-xs text-slate-400">
                  {t.livePreviewEmptyMessage}
                </div>
              ) : (
                <div className="space-y-1">
                  {previewSlides.map((slide, idx) => {
                    const selected = idx === previewSlideIndex;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setPreviewSlideIndex(idx)}
                        onDoubleClick={() => {
                          if (!canControlLive || !previewItem) return;
                          sendCommand({
                            action: 'go_live',
                            scheduleId: selectedSchedule?.id ?? null,
                            scheduleTitle: selectedSchedule?.title ?? '',
                            item: previewItem,
                            slideIndex: idx,
                          });
                        }}
                        className={`w-full rounded border px-2.5 py-2 text-left text-xs transition-colors ${selected
                          ? 'border-sky-500 bg-sky-50/90 dark:bg-sky-950/60'
                          : 'border-transparent hover:border-slate-200 hover:bg-white/70 dark:hover:border-slate-800 dark:hover:bg-slate-900/70'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sky-700 dark:text-sky-400">
                            {slide.sectionLabel || `#${idx + 1}`}
                          </span>
                          <span className="text-[10px] text-slate-400 tabular-nums">#{idx + 1}</span>
                        </div>
                        <p className="mt-1 whitespace-pre-line leading-relaxed text-slate-800 dark:text-slate-200">
                          {slide.text}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {previewSlides.length > 0 && (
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
            )}
          </div>

          {/* Preview 16:9 canvas at bottom (Quelea-style) */}
          {(() => {
            const previewTheme = previewItem?.themeId
              ? themes.find((th) => th.id === previewItem.themeId) ?? liveState?.activeTheme
              : liveState?.activeTheme;
            const previewStyle = previewTheme?.mainStyle;
            const previewBgVideoUrl =
              previewItem?.backgroundVideoUrl ??
              (previewStyle?.backgroundType === 'video' ? previewStyle.backgroundImageUrl : null);
            const previewBgImageUrl =
              !previewBgVideoUrl && previewStyle?.backgroundType === 'image'
                ? previewStyle.backgroundImageUrl
                : null;

            return (
              <div
                className="relative flex aspect-video w-full flex-col justify-between overflow-hidden rounded-md border border-slate-800 bg-black p-4 text-white"
                style={
                  previewStyle
                    ? {
                        background:
                          previewStyle.backgroundType === 'gradient'
                            ? `linear-gradient(135deg, ${previewStyle.backgroundColor}, ${previewStyle.backgroundGradientEnd})`
                            : previewStyle.backgroundColor,
                        color: previewStyle.textColor,
                        fontFamily:
                          FONT_FAMILY_STACKS[previewStyle.fontFamily] ?? FONT_FAMILY_STACKS.sans,
                      }
                    : undefined
                }
              >
                {previewBgVideoUrl &&
                  !currentPreviewSlide?.imageUrl &&
                  !currentPreviewSlide?.videoUrl &&
                  !currentPreviewSlide?.pdfUrl && (
                    <>
                      <video
                        key={previewBgVideoUrl}
                        src={previewBgVideoUrl}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      <div
                        className="pointer-events-none absolute inset-0 bg-black"
                        style={{ opacity: previewStyle?.overlayOpacity ?? 0.45 }}
                      />
                    </>
                  )}
                {previewBgImageUrl &&
                  !currentPreviewSlide?.imageUrl &&
                  !currentPreviewSlide?.videoUrl &&
                  !currentPreviewSlide?.pdfUrl && (
                    <>
                      <img
                        src={previewBgImageUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      <div
                        className="pointer-events-none absolute inset-0 bg-black"
                        style={{ opacity: previewStyle?.overlayOpacity ?? 0.45 }}
                      />
                    </>
                  )}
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
                ) : currentPreviewSlide?.videoUrl ? (
                  <>
                    <video
                      key={currentPreviewSlide.videoUrl}
                      src={currentPreviewSlide.videoUrl}
                      controls
                      muted
                      playsInline
                      className={`absolute inset-0 h-full w-full ${IMAGE_FIT_CLASSES[currentPreviewSlide.imageFit ?? 'contain']}`}
                    />
                    <div className="pointer-events-none relative z-10 flex items-center justify-between text-[11px] text-white">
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
                ) : currentPreviewSlide?.pdfUrl ? (
                  <>
                    <iframe
                      key={`${currentPreviewSlide.pdfUrl}#page=${currentPreviewSlide.pdfPage ?? 1}`}
                      src={`${currentPreviewSlide.pdfUrl}#page=${currentPreviewSlide.pdfPage ?? 1}&view=Fit&toolbar=0&navpanes=0`}
                      title={currentPreviewSlide.text || previewItem?.title || 'PDF'}
                      className="absolute inset-0 h-full w-full border-0 bg-white"
                    />
                    <div className="pointer-events-none relative z-10 flex items-center justify-between text-[11px] text-white">
                      <span className="rounded bg-black/65 px-1.5 py-0.5">
                        {currentPreviewSlide.sectionLabel ?? previewItem?.title ?? ''}
                      </span>
                      {previewSlides.length > 0 && (
                        <span className="rounded bg-black/65 px-1.5 py-0.5 tabular-nums">
                          {previewSlideIndex + 1} / {previewSlides.length}
                        </span>
                      )}
                    </div>
                  </>
                ) : previewItem?.kind === 'countdown' ? null : (
                  <>
                    <div className="relative z-10 flex min-h-[1rem] items-center justify-between text-[11px] opacity-75">
                      <span>{currentPreviewSlide?.sectionLabel ?? ''}</span>
                      {previewSlides.length > 0 && (
                        <span className="tabular-nums">
                          {previewSlideIndex + 1} / {previewSlides.length}
                        </span>
                      )}
                    </div>

                    <div className="relative z-10 flex flex-1 flex-col items-center justify-center text-center">
                      {currentPreviewSlide ? (
                        <>
                          <p
                            className="whitespace-pre-line text-base font-semibold leading-snug drop-shadow sm:text-lg"
                            style={{
                              fontWeight: previewStyle
                                ? (FONT_WEIGHT_VALUES[previewStyle.fontWeight ?? 'semibold'] ?? 600)
                                : undefined,
                              letterSpacing: previewStyle
                                ? LETTER_SPACING_VALUES[previewStyle.letterSpacing ?? 'normal']
                                : undefined,
                            }}
                          >
                            {currentPreviewSlide.text}
                          </p>
                          {currentPreviewSlide.secondaryText && (
                            <p
                              className="mt-2 whitespace-pre-line text-xs font-normal leading-snug opacity-95"
                              style={{ color: previewStyle?.accentColor ?? '#fde68a' }}
                            >
                              {currentPreviewSlide.secondaryText}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-xs opacity-70">{t.livePreviewEmptyMessage}</p>
                      )}
                    </div>

                    <div className="relative z-10 min-h-[1rem] text-right text-[11px] opacity-75">
                      {previewItem?.subtitle ?? ''}
                    </div>
                  </>
                )}
                {previewItem?.kind === 'countdown' &&
                  previewItem.countdownConfig &&
                  renderCanvasCountdownBadge({
                    formatted: formatCountdownSeconds(
                      previewItem.countdownConfig.durationSeconds,
                      previewItem.countdownConfig.format ?? 'mm_ss',
                    ),
                    label: previewItem.countdownConfig.label,
                    position: previewItem.countdownConfig.position ?? 'top-right',
                    size: previewItem.countdownConfig.size ?? 'md',
                    styleVariant: previewItem.countdownConfig.style ?? 'card',
                  })}
              </div>
            );
          })()}
        </section>

        {/* Column 3: LIVE (Quelea-style: slide list on top, 16:9 canvas below) */}
        <section
          aria-label={t.liveOnAirTitle}
          className="flex flex-col justify-between gap-3 rounded-lg border border-red-500/40 bg-white p-3.5 dark:border-red-500/40 dark:bg-slate-900"
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-wide text-red-600 uppercase dark:text-red-400">
                  {t.liveOnAirTitle} · {t.liveModes[liveMode]}
                </p>
                <h3 className="truncate text-sm font-semibold">
                  {liveState?.itemTitle || '—'}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {canControlLive &&
                  liveState?.itemKind === 'bible' &&
                  bibleTranslations.length > 1 && (
                    <select
                      aria-label={t.bibleSwitchProjectionLabel}
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          void handleSwitchBibleTranslationForTarget('live', e.target.value);
                        }
                      }}
                      className="max-w-[130px] rounded border border-slate-300 bg-transparent px-2 py-1 text-[11px] dark:border-slate-700"
                    >
                      <option value="">{t.bibleSwitchProjectionLabel}…</option>
                      {bibleTranslations.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.code} — {tr.name}
                        </option>
                      ))}
                    </select>
                  )}
                <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                  {LIVE_OUTPUT_MODES.map((mode) => {
                    const active = liveMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        disabled={!canControlLive}
                        onClick={() => toggleOutputMode(mode)}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${active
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
                {canControlLive && liveState?.logoImageUrl && (
                  <button
                    type="button"
                    onClick={() => handleSetLogoImage(null)}
                    className="rounded border border-amber-400/60 px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                  >
                    {t.liveClearLogoButton}
                  </button>
                )}
                {canControlLive && liveState?.itemId && (
                  <button
                    type="button"
                    onClick={() => sendCommand({ action: 'clear_live' })}
                    className="rounded border border-red-400/60 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-500/10 dark:text-red-300"
                  >
                    {t.liveClearLiveButton}
                  </button>
                )}
              </div>
            </div>

            {/* Quelea-style vertical live slide list */}
            <div className="h-[260px] overflow-y-auto rounded-md border border-slate-200 bg-slate-50/70 p-1.5 dark:border-slate-800 dark:bg-slate-950/50">
              {!liveState || liveState.slides.length === 0 ? (
                <div className="flex h-full items-center justify-center px-3 text-center text-xs text-slate-400">
                  {t.liveIdleMessage}
                </div>
              ) : (
                <div className="space-y-1">
                  {liveState.slides.map((slide, idx) => {
                    const active = idx === liveState.slideIndex;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        disabled={!canControlLive}
                        onClick={() => sendCommand({ action: 'goto', slideIndex: idx })}
                        className={`w-full rounded border px-2.5 py-2 text-left text-xs transition-colors ${active
                          ? 'border-red-500 bg-red-50/80 dark:bg-red-950/50'
                          : 'border-transparent hover:border-slate-200 hover:bg-white/70 dark:hover:border-slate-800 dark:hover:bg-slate-900/70'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sky-700 dark:text-sky-400">
                            {slide.sectionLabel || `#${idx + 1}`}
                          </span>
                          <span className="text-[10px] text-slate-400 tabular-nums">#{idx + 1}</span>
                        </div>
                        <p className="mt-1 whitespace-pre-line leading-relaxed text-slate-800 dark:text-slate-200">
                          {slide.text}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Prev / Next transport */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                disabled={!canControlLive || !liveState || liveState.slideIndex <= 0}
                onClick={() => sendCommand({ action: 'prev' })}
                className="rounded-md border border-slate-300 px-3 py-1 font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t.slidePrev} ({formatKeyBadge(shortcuts.prev)})
              </button>
              <span className="tabular-nums text-slate-500 dark:text-slate-400">
                {liveState && liveState.slides.length > 0
                  ? `${liveState.slideIndex + 1} / ${liveState.slides.length}`
                  : '0 / 0'}
              </span>
              <button
                type="button"
                disabled={
                  !canControlLive ||
                  !liveState ||
                  liveState.slides.length === 0 ||
                  liveState.slideIndex >= liveState.slides.length - 1
                }
                onClick={() => sendCommand({ action: 'next' })}
                className="rounded-md bg-slate-900 px-3 py-1 font-medium text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                {t.slideNext} ({formatKeyBadge(shortcuts.next)})
              </button>
            </div>
          </div>

          {/* Live 16:9 canvas at bottom (Quelea-style) */}
          {(() => {
            const style = liveState?.activeTheme?.mainStyle;
            const fadeMs = style?.fadeDurationMs ?? 600;
            const activeBgVideoUrl =
              liveState?.backgroundVideoUrl ??
              (style?.backgroundType === 'video' ? style.backgroundImageUrl : null);
            const activeBgImageUrl =
              !activeBgVideoUrl && style?.backgroundType === 'image'
                ? style.backgroundImageUrl
                : null;

            return (
              <div
                className="relative flex aspect-video w-full flex-col justify-between overflow-hidden rounded-md border border-slate-800 bg-black p-4 text-white"
                style={
                  style
                    ? {
                      background:
                        style.backgroundType === 'gradient'
                          ? `linear-gradient(135deg, ${style.backgroundColor}, ${style.backgroundGradientEnd})`
                          : style.backgroundColor,
                      color: style.textColor,
                      fontFamily: FONT_FAMILY_STACKS[style.fontFamily] ?? FONT_FAMILY_STACKS.sans,
                      fontWeight: FONT_WEIGHT_VALUES[style.fontWeight ?? 'semibold'],
                      fontStyle: style.fontItalic ? 'italic' : 'normal',
                      letterSpacing: LETTER_SPACING_VALUES[style.letterSpacing ?? 'normal'],
                    }
                    : undefined
                }
              >
                {activeBgVideoUrl &&
                  !currentLiveSlide?.imageUrl &&
                  !currentLiveSlide?.videoUrl &&
                  !currentLiveSlide?.pdfUrl && (
                    <>
                      <video
                        key={activeBgVideoUrl}
                        src={activeBgVideoUrl}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-black"
                        style={{ opacity: style?.overlayOpacity ?? 0.45 }}
                      />
                    </>
                  )}
                {activeBgImageUrl &&
                  !currentLiveSlide?.imageUrl &&
                  !currentLiveSlide?.videoUrl &&
                  !currentLiveSlide?.pdfUrl && (
                    <>
                      <img
                        src={activeBgImageUrl}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-black"
                        style={{ opacity: style?.overlayOpacity ?? 0.45 }}
                      />
                    </>
                  )}

                <div
                  className="relative z-10 flex h-full w-full flex-col justify-between transition-opacity ease-in-out"
                  style={{
                    opacity: liveMode === 'normal' ? 1 : 0,
                    transitionDuration: `${fadeMs}ms`,
                  }}
                >
                  {currentLiveSlide?.imageUrl ? (
                    <>
                      <img
                        src={currentLiveSlide.imageUrl}
                        alt={currentLiveSlide.text || liveState?.itemTitle || ''}
                        referrerPolicy="no-referrer"
                        className={`absolute inset-0 h-full w-full ${IMAGE_FIT_CLASSES[currentLiveSlide.imageFit ?? 'contain']}`}
                      />
                      <div className="relative z-10 flex items-center justify-between text-[11px] text-white">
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
                  ) : currentLiveSlide?.videoUrl ? (
                    <>
                      <video
                        key={`${currentLiveSlide.videoUrl}-${liveState?.videoPlayback?.commandSeq ?? 0}`}
                        src={currentLiveSlide.videoUrl}
                        autoPlay={liveState?.videoPlayback?.playing ?? true}
                        loop={liveState?.videoPlayback?.loop ?? false}
                        muted
                        playsInline
                        className={`absolute inset-0 h-full w-full ${IMAGE_FIT_CLASSES[currentLiveSlide.imageFit ?? 'contain']}`}
                      />
                      <div className="relative z-10 flex items-center justify-between text-[11px] text-white">
                        <span className="rounded bg-black/55 px-1.5 py-0.5">
                          🎬 {currentLiveSlide.sectionLabel ?? liveState?.itemTitle ?? ''}
                        </span>
                        {liveState && liveState.slides.length > 0 && (
                          <span className="rounded bg-black/55 px-1.5 py-0.5 tabular-nums">
                            {liveState.slideIndex + 1} / {liveState.slides.length}
                          </span>
                        )}
                      </div>
                    </>
                  ) : currentLiveSlide?.pdfUrl ? (
                    <>
                      <iframe
                        key={`${currentLiveSlide.pdfUrl}#page=${currentLiveSlide.pdfPage ?? 1}`}
                        src={`${currentLiveSlide.pdfUrl}#page=${currentLiveSlide.pdfPage ?? 1}&view=Fit&toolbar=0&navpanes=0`}
                        title={currentLiveSlide.text || liveState?.itemTitle || 'PDF'}
                        className="absolute inset-0 h-full w-full border-0 bg-white"
                      />
                      <div className="relative z-10 flex items-center justify-between text-[11px] text-white">
                        <span className="rounded bg-black/65 px-1.5 py-0.5">
                          {currentLiveSlide.sectionLabel ?? liveState?.itemTitle ?? ''}
                        </span>
                        {liveState && liveState.slides.length > 0 && (
                          <span className="rounded bg-black/65 px-1.5 py-0.5 tabular-nums">
                            {liveState.slideIndex + 1} / {liveState.slides.length}
                          </span>
                        )}
                      </div>
                    </>
                  ) : liveState?.itemKind === 'countdown' && liveCountdown.active ? null : (
                    <>
                      <div className="flex min-h-[1rem] items-center justify-between text-[11px] opacity-75">
                        <span>{currentLiveSlide?.sectionLabel ?? ''}</span>
                        {liveState && liveState.slides.length > 0 && (
                          <span className="tabular-nums">
                            {liveState.slideIndex + 1} / {liveState.slides.length}
                          </span>
                        )}
                      </div>

                      <div
                        className={`flex flex-1 flex-col items-center text-center ${VERTICAL_ALIGN_CLASSES[style?.verticalAlign ?? 'center']
                          }`}
                      >
                        {currentLiveSlide ? (
                          <>
                            <p
                              className="whitespace-pre-line text-base leading-snug sm:text-lg"
                              style={{
                                textShadow: style?.textShadow
                                  ? '0 2px 12px rgba(0,0,0,0.75)'
                                  : 'none',
                              }}
                            >
                              {currentLiveSlide.text}
                            </p>
                            {(liveState?.showSubtitles ?? true) &&
                              currentLiveSlide.secondaryText && (
                                <p
                                  className="mt-2 whitespace-pre-line text-xs font-normal leading-snug opacity-95"
                                  style={{ color: style?.accentColor ?? '#fde68a' }}
                                >
                                  {currentLiveSlide.secondaryText}
                                </p>
                              )}
                          </>
                        ) : (
                          <p className="text-xs opacity-70">{t.liveIdleMessage}</p>
                        )}
                      </div>

                      <div className="min-h-[1rem] text-right text-[11px] opacity-75">
                        {liveState?.itemSubtitle ?? ''}
                      </div>
                    </>
                  )}
                </div>

                {liveCountdown.active &&
                  liveState?.countdown?.showOnMain !== false &&
                  renderCanvasCountdownBadge({
                    formatted: liveCountdown.formatted,
                    label: liveCountdown.label,
                    position: liveState?.countdown?.position ?? 'top-right',
                    size: liveState?.countdown?.size ?? 'md',
                    styleVariant: liveState?.countdown?.style ?? 'card',
                    expired: liveCountdown.expired,
                  })}

                <div
                  className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center transition-opacity ease-in-out"
                  style={{
                    opacity: liveMode === 'clear' ? 1 : 0,
                    transitionDuration: `${fadeMs}ms`,
                  }}
                >
                  <span className="rounded bg-black/45 px-2.5 py-1 text-xs font-medium text-slate-200">
                    {t.liveModes.clear}
                  </span>
                </div>

                <div
                  className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center transition-opacity ease-in-out"
                  style={{
                    opacity: liveMode === 'logo' ? 1 : 0,
                    transitionDuration: `${fadeMs}ms`,
                  }}
                >
                  {liveState?.logoImageUrl ? (
                    <img
                      src={liveState.logoImageUrl}
                      alt={liveState.logoTitle || workspaceName}
                      referrerPolicy="no-referrer"
                      className="max-h-[70%] max-w-[75%] object-contain drop-shadow"
                    />
                  ) : (
                    <p className="text-xl font-semibold tracking-tight drop-shadow">
                      {liveState?.logoTitle || workspaceName}
                    </p>
                  )}
                </div>

                <div
                  className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black transition-opacity ease-in-out"
                  style={{
                    opacity: liveMode === 'black' ? 1 : 0,
                    transitionDuration: `${fadeMs}ms`,
                  }}
                >
                  <p className="text-xs font-medium text-slate-500">{t.liveModes.black}</p>
                </div>
              </div>
            );
          })()}
        </section>
      </div>

      {/* Extra Studio Controls & Tools preserved below the 3-column Quelea deck */}
      <div className="space-y-6">
        {canControlLive && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">{t.liveThemeLabel}:</span>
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

              {videoAssets.length > 0 && (
                <label className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    {t.liveBackgroundVideoLabel}:
                  </span>
                  <select
                    aria-label={t.liveBackgroundVideoLabel}
                    value={liveState?.backgroundVideoUrl ?? ''}
                    onChange={(e) =>
                      sendCommand({
                        action: 'set_background_video',
                        backgroundVideoUrl: e.target.value || null,
                      })
                    }
                    className="max-w-[160px] rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                  >
                    <option value="">{t.liveBackgroundVideoNone}</option>
                    {videoAssets.map((vid) => (
                      <option key={vid.id} value={vid.url}>
                        🎬 {vid.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <button
                type="button"
                onClick={() =>
                  sendCommand({
                    action: 'set_subtitles',
                    showSubtitles: !(liveState?.showSubtitles ?? true),
                  })
                }
                className={`rounded border px-2.5 py-1 text-xs font-medium ${(liveState?.showSubtitles ?? true)
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
              >
                {t.liveSubtitlesToggleLabel}:{' '}
                {(liveState?.showSubtitles ?? true)
                  ? t.liveSubtitlesActive
                  : t.liveSubtitlesHidden}
              </button>

              <button
                type="button"
                onClick={() => setShowShortcuts((v) => !v)}
                className="rounded border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t.liveShortcutsToggle}
              </button>
            </div>

            <form
              onSubmit={handleSendStageMessage}
              className="flex min-w-[260px] flex-1 flex-wrap items-center gap-2"
            >
              <input
                type="text"
                maxLength={240}
                aria-label={t.liveStageMessageLabel}
                placeholder={t.liveStageMessagePlaceholder}
                value={stageMessageInput}
                onChange={(e) => setStageMessageInput(e.target.value)}
                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-transparent px-2.5 py-1 text-xs dark:border-slate-700"
              />
              <button
                type="submit"
                className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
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
                  className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {t.liveStageMessageClear}
                </button>
              )}
            </form>
          </section>
        )}

        {(liveState?.itemKind === 'video' || Boolean(currentLiveSlide?.videoUrl)) &&
          canControlLive && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs">
              <span className="font-semibold text-sky-800 dark:text-sky-300">
                🎬 {t.liveVideoControlsHeading}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    sendCommand({
                      action: 'control_video',
                      videoControl: liveState?.videoPlayback?.playing ? 'pause' : 'play',
                    })
                  }
                  className="rounded bg-sky-600 px-2.5 py-1 font-semibold text-white hover:bg-sky-500"
                >
                  {liveState?.videoPlayback?.playing ? t.liveVideoPause : t.liveVideoPlay}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    sendCommand({
                      action: 'control_video',
                      videoControl: 'restart',
                    })
                  }
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  {t.liveVideoRestart}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    sendCommand({
                      action: 'control_video',
                      videoControl: 'toggle_mute',
                    })
                  }
                  className={`rounded border px-2.5 py-1 font-medium ${liveState?.videoPlayback?.muted
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
                    }`}
                >
                  {liveState?.videoPlayback?.muted ? t.liveVideoUnmute : t.liveVideoMute}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    sendCommand({
                      action: 'control_video',
                      videoControl: 'toggle_loop',
                    })
                  }
                  className={`rounded border px-2.5 py-1 font-medium ${liveState?.videoPlayback?.loop
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                    : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
                    }`}
                >
                  {liveState?.videoPlayback?.loop ? t.liveVideoLoopOn : t.liveVideoLoopOff}
                </button>
              </div>
            </div>
          )}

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

        {/* Live Countdown Timer & Overlay Announcement Banner Controls (RF-11) */}
        {canControlLive && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Countdown Timer Card */}
            <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{t.liveCountdownHeading}</h3>
                {liveState?.countdown?.active && (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-700 tabular-nums dark:text-amber-300">
                    {liveState.countdown.running ? 'ON AIR' : 'PAUSED'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[1, 3, 5, 10, 15].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setCountdownMinutes(mins)}
                    className={`rounded border px-2 py-1 font-medium tabular-nums ${countdownMinutes === mins
                      ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
                      }`}
                  >
                    {mins}m
                  </button>
                ))}
                <label className="ml-auto flex items-center gap-1.5">
                  <span className="text-slate-500 dark:text-slate-400">
                    {t.liveCountdownDurationLabel}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    aria-label={t.liveCountdownDurationLabel}
                    value={countdownMinutes}
                    onChange={(e) =>
                      setCountdownMinutes(Math.min(180, Math.max(1, Number(e.target.value) || 1)))
                    }
                    className="w-16 rounded border border-slate-300 bg-transparent px-2 py-1 text-xs tabular-nums dark:border-slate-700"
                  />
                </label>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  maxLength={80}
                  aria-label={t.liveCountdownLabelPlaceholder}
                  placeholder={t.liveCountdownLabelPlaceholder}
                  value={countdownLabel}
                  onChange={(e) => setCountdownLabel(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                />
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={countdownShowOnMain}
                      onChange={(e) => setCountdownShowOnMain(e.target.checked)}
                    />
                    <span>{t.liveCountdownShowOnMain}</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={countdownShowOnStage}
                      onChange={(e) => setCountdownShowOnStage(e.target.checked)}
                    />
                    <span>{t.liveCountdownShowOnStage}</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <label className="space-y-1">
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {t.liveCountdownPositionLabel}
                  </span>
                  <select
                    aria-label={t.liveCountdownPositionLabel}
                    value={countdownPosition}
                    onChange={(e) => setCountdownPosition(e.target.value as CountdownPosition)}
                    className="w-full rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                  >
                    {COUNTDOWN_POSITIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {t.liveCountdownPositions[pos]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {t.liveCountdownSizeLabel}
                  </span>
                  <select
                    aria-label={t.liveCountdownSizeLabel}
                    value={countdownSize}
                    onChange={(e) => setCountdownSize(e.target.value as CountdownSize)}
                    className="w-full rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                  >
                    {COUNTDOWN_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {t.liveCountdownSizes[sz]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {t.liveCountdownFormatLabel}
                  </span>
                  <select
                    aria-label={t.liveCountdownFormatLabel}
                    value={countdownFormat}
                    onChange={(e) => setCountdownFormat(e.target.value as CountdownFormat)}
                    className="w-full rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                  >
                    {COUNTDOWN_FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {t.liveCountdownFormats[fmt]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {t.liveCountdownStyleLabel}
                  </span>
                  <select
                    aria-label={t.liveCountdownStyleLabel}
                    value={countdownStyle}
                    onChange={(e) => setCountdownStyle(e.target.value as CountdownStyle)}
                    className="w-full rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                  >
                    {COUNTDOWN_STYLES.map((st) => (
                      <option key={st} value={st}>
                        {t.liveCountdownStyles[st]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    sendCommand({
                      action: 'set_countdown',
                      countdown: {
                        command: 'start',
                        durationSeconds: countdownMinutes * 60,
                        label: countdownLabel.trim(),
                        showOnMain: countdownShowOnMain,
                        showOnStage: countdownShowOnStage,
                        position: countdownPosition,
                        size: countdownSize,
                        format: countdownFormat,
                        style: countdownStyle,
                      },
                    })
                  }
                  className="rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                >
                  {t.liveCountdownStart}
                </button>
                {canControlLive && (
                  <button
                    type="button"
                    onClick={() =>
                      void appendItemToSelectedSchedule(
                        countdownToScheduleItem({
                          durationSeconds: Math.max(10, Math.round(countdownMinutes * 60)),
                          label: countdownLabel.trim(),
                          showOnMain: countdownShowOnMain,
                          showOnStage: countdownShowOnStage,
                          position: countdownPosition,
                          size: countdownSize,
                          format: countdownFormat,
                          style: countdownStyle,
                        }),
                      )
                    }
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {t.liveCountdownAddToSchedule}
                  </button>
                )}
                {liveState?.countdown?.active && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        sendCommand({
                          action: 'set_countdown',
                          countdown: {
                            command: liveState.countdown?.running ? 'pause' : 'resume',
                          },
                        })
                      }
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {liveState.countdown.running
                        ? t.liveCountdownPause
                        : t.liveCountdownResume}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        sendCommand({
                          action: 'set_countdown',
                          countdown: { command: 'reset' },
                        })
                      }
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.liveCountdownReset}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        sendCommand({
                          action: 'set_countdown',
                          countdown: { command: 'stop' },
                        })
                      }
                      className="rounded-md border border-red-400/60 px-2.5 py-1.5 font-medium text-red-700 hover:bg-red-500/10 dark:text-red-300"
                    >
                      {t.liveCountdownStop}
                    </button>
                  </>
                )}
              </div>
            </section>

            {/* Announcement Overlay Banner Card */}
            <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{t.liveAnnouncementHeading}</h3>
                {liveState?.announcement?.active && (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                    ON AIR
                  </span>
                )}
              </div>

              <input
                type="text"
                maxLength={240}
                aria-label={t.liveAnnouncementHeading}
                placeholder={t.liveAnnouncementPlaceholder}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
              />

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {t.liveAnnouncementPositionLabel}
                  </span>
                  <select
                    aria-label={t.liveAnnouncementPositionLabel}
                    value={announcementPosition}
                    onChange={(e) =>
                      setAnnouncementPosition(e.target.value as 'bottom' | 'top')
                    }
                    className="w-full rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                  >
                    <option value="bottom">{t.liveAnnouncementPositions.bottom}</option>
                    <option value="top">{t.liveAnnouncementPositions.top}</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {t.liveAnnouncementStyleLabel}
                  </span>
                  <select
                    aria-label={t.liveAnnouncementStyleLabel}
                    value={announcementStyle}
                    onChange={(e) =>
                      setAnnouncementStyle(e.target.value as 'banner' | 'ticker')
                    }
                    className="w-full rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                  >
                    <option value="banner">{t.liveAnnouncementStyles.banner}</option>
                    <option value="ticker">{t.liveAnnouncementStyles.ticker}</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={!announcementText.trim()}
                  onClick={() =>
                    sendCommand({
                      action: 'set_announcement',
                      announcement: {
                        active: true,
                        text: announcementText.trim(),
                        position: announcementPosition,
                        style: announcementStyle,
                      },
                    })
                  }
                  className="rounded-md bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-500 disabled:opacity-40"
                >
                  {t.liveAnnouncementPublish}
                </button>
                {liveState?.announcement?.active && (
                  <button
                    type="button"
                    onClick={() =>
                      sendCommand({
                        action: 'set_announcement',
                        announcement: { active: false, text: '' },
                      })
                    }
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {t.liveAnnouncementClear}
                  </button>
                )}
              </div>
            </section>
          </div>
        )
        }

        {/* Intelligent Slide Automation & Singing Recognition (RF-12) */}
        {
          canControlLive && (
            <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              {(() => {
                const autoState = liveState?.automation ?? DEFAULT_LIVE_AUTOMATION_STATE;
                const isActive = autoState.mode !== 'off';
                return (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold">{t.liveAutomationHeading}</h3>
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase ${autoState.mode === 'auto'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : autoState.mode === 'assist'
                                ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                                : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                          >
                            {t.liveAutomationModes[autoState.mode]}
                          </span>
                          {autoState.autoAdvanced && (
                            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                              {t.liveAutomationAutoAdvancedBadge}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {t.liveAutomationDescription}
                        </p>
                      </div>

                      {isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            stopMicrophoneListening();
                            sendCommand({
                              action: 'set_automation',
                              automation: { mode: 'off' },
                            });
                          }}
                          className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                        >
                          {t.liveAutomationDisableNowButton}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="space-y-1 text-xs">
                        <span className="block font-medium text-slate-600 dark:text-slate-300">
                          {t.liveAutomationModeLabel}
                        </span>
                        <select
                          aria-label={t.liveAutomationModeLabel}
                          value={autoState.mode}
                          onChange={(e) => {
                            const nextMode = e.target.value as AutomationMode;
                            if (nextMode === 'off') {
                              stopMicrophoneListening();
                            }
                            sendCommand({
                              action: 'set_automation',
                              automation: { mode: nextMode },
                            });
                          }}
                          className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                        >
                          {AUTOMATION_MODES.map((m) => (
                            <option key={m} value={m}>
                              {t.liveAutomationModes[m]}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1 text-xs">
                        <span className="block font-medium text-slate-600 dark:text-slate-300">
                          {t.liveAutomationProviderLabel}
                        </span>
                        <select
                          aria-label={t.liveAutomationProviderLabel}
                          value={autoState.provider}
                          onChange={(e) =>
                            sendCommand({
                              action: 'set_automation',
                              automation: { provider: e.target.value as SttProviderId },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                        >
                          {STT_PROVIDERS.map((p) => (
                            <option key={p} value={p}>
                              {t.liveAutomationProviders[p]}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1 text-xs">
                        <span className="block font-medium text-slate-600 dark:text-slate-300">
                          {t.liveAutomationLanguageLabel}
                        </span>
                        <select
                          aria-label={t.liveAutomationLanguageLabel}
                          value={autoState.language}
                          onChange={(e) =>
                            sendCommand({
                              action: 'set_automation',
                              automation: { language: e.target.value },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                        >
                          <option value="it-IT">Italiano (it-IT)</option>
                          <option value="en-US">English (en-US)</option>
                          <option value="es-ES">Español (es-ES)</option>
                          <option value="fr-FR">Français (fr-FR)</option>
                          <option value="de-DE">Deutsch (de-DE)</option>
                          <option value="pt-BR">Português (pt-BR)</option>
                        </select>
                      </label>

                      <label className="space-y-1 text-xs">
                        <span className="block font-medium text-slate-600 dark:text-slate-300">
                          {t.liveAutomationThresholdLabel} (
                          {Math.round(autoState.confidenceThreshold * 100)}%)
                        </span>
                        <select
                          aria-label={t.liveAutomationThresholdLabel}
                          value={String(autoState.confidenceThreshold)}
                          onChange={(e) =>
                            sendCommand({
                              action: 'set_automation',
                              automation: { confidenceThreshold: Number(e.target.value) },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700"
                        >
                          <option value="0.45">45%</option>
                          <option value="0.6">60%</option>
                          <option value="0.7">70%</option>
                          <option value="0.8">80%</option>
                        </select>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={autoState.allowSectionJumps}
                          onChange={(e) =>
                            sendCommand({
                              action: 'set_automation',
                              automation: { allowSectionJumps: e.target.checked },
                            })
                          }
                        />
                        <span>{t.liveAutomationAllowJumpsLabel}</span>
                      </label>

                      {isActive && autoState.provider === 'browser_speech' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              micListening ? stopMicrophoneListening() : startMicrophoneListening()
                            }
                            className={`rounded-md px-3 py-1.5 font-semibold text-white ${micListening
                              ? 'bg-amber-600 hover:bg-amber-500'
                              : 'bg-sky-600 hover:bg-sky-500'
                              }`}
                          >
                            {micListening ? t.liveAutomationMicStop : t.liveAutomationMicStart}
                          </button>
                        </div>
                      )}
                    </div>

                    {!micSupported && autoState.provider === 'browser_speech' && (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        {t.liveAutomationMicUnsupported}
                      </p>
                    )}

                    {isActive && (
                      <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                        <form onSubmit={handleSendTranscript} className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            maxLength={320}
                            aria-label={t.liveAutomationTranscriptPlaceholder}
                            placeholder={t.liveAutomationTranscriptPlaceholder}
                            value={transcriptInput}
                            onChange={(e) => setTranscriptInput(e.target.value)}
                            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                          />
                          <button
                            type="submit"
                            disabled={!transcriptInput.trim()}
                            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                          >
                            {t.liveAutomationSendTranscriptButton}
                          </button>
                        </form>

                        {autoState.lastTranscript && (
                          <div className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-950/60">
                            <div>
                              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                {t.liveAutomationLastTranscriptLabel}
                              </span>
                              <p className="mt-0.5 italic text-slate-800 dark:text-slate-200">
                                “{autoState.lastTranscript}”
                              </p>
                            </div>

                            <div>
                              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                {t.liveAutomationMatchedSlideLabel}
                              </span>
                              <p className="mt-0.5 font-medium tabular-nums text-slate-800 dark:text-slate-200">
                                {autoState.matchedSlideIndex !== null
                                  ? `#${autoState.matchedSlideIndex + 1}${autoState.matchedSectionLabel
                                    ? ` · ${autoState.matchedSectionLabel}`
                                    : ''
                                  } (${Math.round(autoState.confidence * 100)}%)`
                                  : '—'}
                              </p>
                              {autoState.matchedSlideIndex !== null &&
                                liveState &&
                                autoState.matchedSlideIndex !== liveState.slideIndex && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      sendCommand({
                                        action: 'goto',
                                        slideIndex: autoState.matchedSlideIndex!,
                                      })
                                    }
                                    className="mt-1.5 rounded bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-500"
                                  >
                                    {t.liveAutomationApplyMatchButton} (#
                                    {autoState.matchedSlideIndex + 1})
                                  </button>
                                )}
                            </div>

                            <div>
                              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                {t.liveAutomationPredictedNextLabel}
                              </span>
                              <p className="mt-0.5 font-medium tabular-nums text-slate-800 dark:text-slate-200">
                                {autoState.predictedNextSlideIndex !== null
                                  ? `#${autoState.predictedNextSlideIndex + 1}${autoState.predictedNextSectionLabel
                                    ? ` · ${autoState.predictedNextSectionLabel}`
                                    : ''
                                  }`
                                  : '—'}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </section>
          )
        }

        {/* Connected Displays & Output Launcher (RF-05, RF-11) */}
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
                href={obsDisplayPath}
                target="_blank"
                rel="noreferrer"
                className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 font-medium no-underline hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t.liveOpenObsDisplay}
              </a>
              <button
                type="button"
                onClick={() => void copyDisplayUrl('obs')}
                className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {copiedUrlKind === 'obs' ? t.liveUrlCopied : `${t.liveCopyUrl} (${t.obs})`}
              </button>
              <a
                href={lyricsDisplayPath}
                target="_blank"
                rel="noreferrer"
                className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 font-medium no-underline hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t.liveOpenLyricsDisplay}
              </a>
              <button
                type="button"
                onClick={() => void copyDisplayUrl('lyrics')}
                className="rounded-md border border-slate-300 px-2.5 py-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {copiedUrlKind === 'lyrics' ? t.liveUrlCopied : t.liveCopyLyricsUrl}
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
              <button
                type="button"
                onClick={() => setQrModalTarget('remote')}
                className="rounded-md border border-sky-500/60 bg-sky-500/10 px-3 py-1.5 font-medium text-sky-800 hover:bg-sky-500/20 dark:text-sky-300"
              >
                {t.qrOpenModal}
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
                      {dsp.id} ·{' '}
                      {dsp.profile === 'stage'
                        ? t.stage
                        : dsp.profile === 'obs'
                          ? t.obs
                          : dsp.profile === 'lyrics'
                            ? t.lyrics
                            : t.main}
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
                        <option value="obs">{t.obs}</option>
                        <option value="lyrics">{t.lyrics}</option>
                      </select>
                    </label>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Live Session Audio Recording (§2.2) */}
        {
          canControlLive && (
            <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold">{t.liveAudioRecHeading}</h3>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-bold tabular-nums ${recState === 'recording'
                        ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                        : recState === 'paused'
                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                    >
                      {recState === 'recording'
                        ? 'REC'
                        : recState === 'paused'
                          ? t.liveAudioRecPause
                          : 'IDLE'}{' '}
                      · {formatRecClock(recSeconds)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {t.liveAudioRecDescription}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {recState === 'idle' || recState === 'stopped' ? (
                    <button
                      type="button"
                      onClick={() => void startAudioRecording()}
                      className="rounded-md bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-500"
                    >
                      {t.liveAudioRecStart}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={pauseOrResumeAudioRecording}
                        className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        {recState === 'paused' ? t.liveAudioRecResume : t.liveAudioRecPause}
                      </button>
                      <button
                        type="button"
                        onClick={stopAudioRecording}
                        className="rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                      >
                        {t.liveAudioRecStop}
                      </button>
                    </>
                  )}
                  {recDownloadUrl && (
                    <a
                      href={recDownloadUrl}
                      download={recFilename}
                      className="rounded-md border border-emerald-500/60 bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-800 no-underline hover:bg-emerald-500/25 dark:text-emerald-300"
                    >
                      {t.liveAudioRecDownload}
                    </a>
                  )}
                </div>
              </div>
            </section>
          )
        }
      </div >

      {qrModalTarget && (
        <LaunchQrModal
          t={t}
          workspaceId={workspaceId}
          initialTarget={qrModalTarget}
          onClose={() => setQrModalTarget(null)}
        />
      )}
    </div >
  );
}
