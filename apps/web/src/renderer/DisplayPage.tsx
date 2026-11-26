import { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import type { LiveStateSnapshot, OutputProfile } from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import { OutputRenderer } from './OutputRenderer';

interface DisplayPageProps {
  initialProfile: OutputProfile;
  t: Messages;
}

function getOrCreateDisplayId(): string {
  const key = 'cuelia:display-id';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = `dsp_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `dsp_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function readCachedLiveState(storageKey: string): LiveStateSnapshot | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveStateSnapshot;
    if (parsed && typeof parsed.workspaceId === 'string' && Array.isArray(parsed.slides)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function DisplayPage({ initialProfile, t }: DisplayPageProps) {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const workspaceId = params.get('workspace')?.trim() || '';
  const customLabel = params.get('label')?.trim() || '';
  const cacheKey = `cuelia:last-live:${workspaceId || 'default'}`;

  const [profile, setProfile] = useState<OutputProfile>(initialProfile);
  const [liveState, setLiveState] = useState<LiveStateSnapshot | null>(() =>
    readCachedLiveState(cacheKey),
  );
  const [disconnected, setDisconnected] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setProfile(initialProfile);
  }, [initialProfile]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    const displayId = getOrCreateDisplayId();
    const socket = io({
      transports: ['websocket'],
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 800,
      reconnectionDelayMax: 4000,
      auth: {
        clientType: 'display',
        profile: initialProfile,
        displayId,
        ...(workspaceId ? { workspaceId } : {}),
        ...(customLabel ? { label: customLabel } : {}),
      },
    });

    socket.on('connect', () => {
      setDisconnected(false);
    });

    socket.on('disconnect', () => {
      // RNF-02: Never clear or blank the current slide on disconnect; hold last valid state.
      setDisconnected(true);
    });

    socket.on('display:assigned', (assignment: { profile?: OutputProfile }) => {
      if (
        assignment?.profile === 'main' ||
        assignment?.profile === 'stage' ||
        assignment?.profile === 'obs' ||
        assignment?.profile === 'lyrics'
      ) {
        setProfile(assignment.profile);
      }
    });

    socket.on('live:state', (incoming: LiveStateSnapshot) => {
      setLiveState(incoming);
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(incoming));
      } catch {
        // Ignore storage quota errors in private browsing.
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [initialProfile, workspaceId, customLabel, cacheKey]);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Gracefully ignore if browser restricts fullscreen.
    }
  }

  return (
    <div className="group relative min-h-screen select-none" onDoubleClick={() => void toggleFullscreen()}>
      <OutputRenderer
        profile={profile}
        state={liveState}
        waitingLabel={t.waiting}
        disconnected={disconnected}
        labels={{
          waiting: t.waiting,
          nextSlideHeading: t.displayStageNextHeading,
          endOfItem: t.liveEndOfItemLabel,
          outputLabel: t.displayStageOutputLabel,
          modes: t.liveModes,
          reconnecting: t.displayReconnecting,
        }}
      />

      {/* Unobtrusive hover-only fullscreen toggle (hidden during normal projection) */}
      <div className="pointer-events-none fixed right-4 bottom-4 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100">
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          className="rounded-md border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
        >
          {isFullscreen ? t.displayFullscreenExit : t.displayFullscreenEnter}
        </button>
      </div>
    </div>
  );
}
