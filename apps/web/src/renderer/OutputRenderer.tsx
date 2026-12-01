import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  DEFAULT_MAIN_THEME_STYLE,
  DEFAULT_SLIDE_LAYOUT,
  DEFAULT_STAGE_THEME_STYLE,
  type ImageFitMode,
  type LiveAnnouncementState,
  type LiveCountdownState,
  type LiveOutputMode,
  type LiveStateSnapshot,
  type LiveVideoPlaybackState,
  type OutputProfile,
  type Slide,
  type SlideLayoutConfig,
  type ThemeFontFamily,
  type ThemeFontWeight,
  type ThemeLetterSpacing,
  type ThemeOutputStyle,
  type ThemeVerticalAlign,
} from '../../../../packages/contracts/src/index';

export interface OutputRendererLabels {
  waiting: string;
  nextSlideHeading: string;
  endOfItem: string;
  outputLabel: string;
  modes: Record<LiveOutputMode, string>;
  reconnecting?: string;
}

interface OutputRendererProps {
  profile: OutputProfile;
  state?: LiveStateSnapshot | null;
  slide?: Slide | null;
  waitingLabel: string;
  labels?: Partial<OutputRendererLabels>;
  disconnected?: boolean;
}

export const FONT_FAMILY_STACKS: Record<ThemeFontFamily, string> = {
  sans: '"Plus Jakarta Sans", "DM Sans", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  humanist: 'Optima, Candara, Verdana, "Gill Sans", "Segoe UI", sans-serif',
  geometric: 'Montserrat, Futura, "Century Gothic", "Avenir Next", Avenir, ui-sans-serif, sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  editorial: '"Palatino Linotype", Palatino, "Book Antiqua", Garamond, Baskerville, Georgia, serif',
  slab: 'Rockwell, "Courier Bold", Century, Georgia, serif',
  display: 'Impact, Haettenschweiler, "Arial Black", "Franklin Gothic Heavy", sans-serif',
  condensed: '"Arial Narrow", "Roboto Condensed", "DIN Condensed", Impact, sans-serif',
  rounded: '"Trebuchet MS", "Arial Rounded MT Bold", Nunito,Quicksand, ui-sans-serif, sans-serif',
  mono: '"JetBrains Mono", "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
};

export const FONT_WEIGHT_VALUES: Record<ThemeFontWeight, number> = {
  normal: 400,
  semibold: 600,
  bold: 700,
};

export const LETTER_SPACING_VALUES: Record<ThemeLetterSpacing, string> = {
  tight: '-0.025em',
  normal: '0em',
  wide: '0.045em',
};

export const VERTICAL_ALIGN_CLASSES: Record<ThemeVerticalAlign, string> = {
  top: 'justify-start pt-4',
  center: 'justify-center',
  bottom: 'justify-end pb-4',
};

const BASE_FONT_REM: Record<SlideLayoutConfig['fontSize'], number> = {
  sm: 2.25,
  md: 3.0,
  lg: 3.75,
  xl: 4.5,
};

const TEXT_ALIGN_CLASSES: Record<SlideLayoutConfig['textAlign'], string> = {
  left: 'items-start text-left',
  center: 'items-center text-center',
  right: 'items-end text-right',
};

const IMAGE_FIT_CLASSES: Record<ImageFitMode, string> = {
  contain: 'object-contain',
  cover: 'object-cover',
  fill: 'object-fill',
};

function buildBackgroundStyle(style: ThemeOutputStyle): CSSProperties {
  if (style.backgroundType === 'gradient') {
    return {
      backgroundImage: `linear-gradient(160deg, ${style.backgroundColor} 0%, ${style.backgroundGradientEnd} 100%)`,
    };
  }
  return {
    backgroundColor: style.backgroundColor,
  };
}

function useStageClock(enabled: boolean): string {
  const [timeText, setTimeText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  );

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => {
      setTimeText(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [enabled]);

  return timeText;
}

export function formatCountdownSeconds(
  totalSeconds: number,
  format: LiveCountdownState['format'] = 'mm_ss',
): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  if (format === 'minutes_only') {
    const mins = Math.ceil(clamped / 60);
    return `${mins} min`;
  }
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (format === 'hh_mm_ss' || hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function useCountdownDisplay(countdown: LiveCountdownState | null | undefined): {
  active: boolean;
  formatted: string;
  label: string;
  expired: boolean;
} {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!countdown?.active || !countdown.running || !countdown.targetIso) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [countdown?.active, countdown?.running, countdown?.targetIso]);

  if (!countdown?.active) {
    return { active: false, formatted: '00:00', label: '', expired: false };
  }

  const remainingSec =
    countdown.running && countdown.targetIso
      ? Math.max(0, Math.ceil((new Date(countdown.targetIso).getTime() - nowMs) / 1000))
      : Math.max(0, countdown.remainingSeconds);

  return {
    active: true,
    formatted: formatCountdownSeconds(remainingSec, countdown.format ?? 'mm_ss'),
    label: countdown.label,
    expired: remainingSec === 0,
  };
}

function AnnouncementBannerOverlay({
  announcement,
  accentColor,
}: {
  announcement: LiveAnnouncementState | null | undefined;
  accentColor: string;
}) {
  if (!announcement?.active || !announcement.text) return null;

  return (
    <div
      data-testid="live-announcement-banner"
      className={`pointer-events-none absolute inset-x-0 z-25 flex justify-center px-6 ${
        announcement.position === 'top' ? 'top-6' : 'bottom-6'
      }`}
    >
      <div
        style={{ borderColor: accentColor }}
        className="flex max-w-5xl items-center gap-3 rounded-lg border-l-4 bg-slate-950/90 px-6 py-3.5 text-white shadow-2xl backdrop-blur-md"
      >
        <span
          style={{ backgroundColor: accentColor }}
          className="h-2.5 w-2.5 shrink-0 rounded-full"
        />
        <p className="text-lg font-semibold tracking-tight sm:text-2xl">{announcement.text}</p>
      </div>
    </div>
  );
}

const COUNTDOWN_POSITION_CLASSES = {
  'top-right': 'top-6 right-6 items-end',
  'top-left': 'top-6 left-6 items-start',
  'bottom-right': 'bottom-6 right-6 items-end',
  'bottom-left': 'bottom-6 left-6 items-start',
  center: 'inset-0 items-center justify-center',
} as const;

const COUNTDOWN_SIZE_CLASSES = {
  sm: 'text-xl sm:text-3xl',
  md: 'text-3xl sm:text-5xl',
  lg: 'text-5xl sm:text-7xl',
  xl: 'text-6xl sm:text-8xl',
} as const;

const COUNTDOWN_STYLE_CLASSES = {
  card: 'rounded-xl border border-white/15 bg-slate-950/85 px-6 py-3.5 text-white shadow-2xl backdrop-blur-md',
  minimal: 'px-2 py-1 text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.85)]',
  pill: 'rounded-full border border-white/25 bg-black/80 px-8 py-3 text-white shadow-2xl backdrop-blur-md',
  banner: 'rounded-none border-y-2 border-white/20 bg-slate-950/90 px-8 py-4 text-white shadow-2xl backdrop-blur-md',
} as const;

function CountdownBadgeOverlay({
  countdown,
  accentColor,
}: {
  countdown: LiveCountdownState | null | undefined;
  accentColor: string;
}) {
  const timer = useCountdownDisplay(countdown);
  if (!timer.active || !countdown?.showOnMain) return null;

  const position = countdown.position ?? 'top-right';
  const size = countdown.size ?? 'md';
  const styleVariant = countdown.style ?? 'card';

  return (
    <div
      data-testid="live-countdown-overlay"
      className={`pointer-events-none absolute z-25 flex flex-col ${COUNTDOWN_POSITION_CLASSES[position]}`}
    >
      <div className={`flex flex-col items-center ${COUNTDOWN_STYLE_CLASSES[styleVariant]}`}>
        {timer.label && (
          <span className="text-xs font-semibold uppercase tracking-widest opacity-80">
            {timer.label}
          </span>
        )}
        <span
          style={{ color: timer.expired ? '#f87171' : accentColor }}
          className={`font-mono font-bold tabular-nums ${COUNTDOWN_SIZE_CLASSES[size]}`}
        >
          {timer.formatted}
        </span>
      </div>
    </div>
  );
}

/** Pure rendering boundary for Main Display (audience), Stage View (musicians/speakers) and OBS Overlay (transparent). */
export function OutputRenderer({
  profile,
  state = null,
  slide = null,
  waitingLabel,
  labels,
  disconnected = false,
}: OutputRendererProps) {
  const clock = useStageClock(profile === 'stage');
  const stageCountdown = useCountdownDisplay(state?.countdown);
  const standaloneVideoRef = useRef<HTMLVideoElement | null>(null);
  const lastAppliedVideoSeq = useRef<number>(0);

  const layout = state?.layout ?? DEFAULT_SLIDE_LAYOUT;
  const outputMode: LiveOutputMode = state?.outputMode ?? 'normal';
  const currentSlide = state ? (state.slides[state.slideIndex] ?? null) : slide;
  const nextSlide = state ? (state.slides[state.slideIndex + 1] ?? null) : null;
  const hasActiveContent = Boolean(currentSlide) || outputMode !== 'normal';

  const activeTheme = state?.activeTheme ?? null;
  const mainStyle: ThemeOutputStyle = {
    ...DEFAULT_MAIN_THEME_STYLE,
    ...(activeTheme?.mainStyle ?? {}),
  };
  const stageStyle: ThemeOutputStyle = {
    ...DEFAULT_STAGE_THEME_STYLE,
    ...(activeTheme?.stageStyle ?? {}),
  };

  const videoPlayback: LiveVideoPlaybackState | null = state?.videoPlayback ?? null;

  // Synchronize HTML5 <video> element with live director playback controls (RF-11).
  useEffect(() => {
    const el = standaloneVideoRef.current;
    if (!el || !videoPlayback) return;

    el.muted = videoPlayback.muted;
    el.loop = videoPlayback.loop;

    if (videoPlayback.commandSeq !== lastAppliedVideoSeq.current) {
      lastAppliedVideoSeq.current = videoPlayback.commandSeq;
      if (videoPlayback.lastAction === 'restart') {
        try {
          el.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata is loaded.
        }
      }
    }

    if (videoPlayback.playing && outputMode === 'normal') {
      void el.play().catch(() => {
        // If browser blocks unmuted autoplay on a fresh display tab, fallback to muted playback.
        el.muted = true;
        void el.play().catch(() => {});
      });
    } else {
      el.pause();
    }
  }, [
    videoPlayback,
    outputMode,
    currentSlide?.videoUrl,
  ]);

  const modeLabels: Record<LiveOutputMode, string> = labels?.modes ?? {
    normal: 'LIVE',
    black: 'BLACK',
    clear: 'CLEAR',
    logo: 'LOGO',
  };

  const showSubtitles = state?.showSubtitles !== false;
  const [lyricsFontScale, setLyricsFontScale] = useState(1);
  const [lyricsLightMode, setLyricsLightMode] = useState(false);

  if (profile === 'lyrics') {
    const slides = state?.slides ?? [];
    const activeIdx = state?.slideIndex ?? 0;
    const hideLyrics = outputMode === 'black' || outputMode === 'clear' || outputMode === 'logo';

    return (
      <main
        data-profile="lyrics"
        data-mode={outputMode}
        className={`min-h-screen w-full transition-colors ${
          lyricsLightMode ? 'bg-slate-50 text-slate-900' : 'bg-slate-950 text-slate-100'
        }`}
      >
        <div className="mx-auto max-w-2xl px-4 py-5 sm:px-6">
          <header
            className={`sticky top-0 z-20 mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-3 backdrop-blur-md ${
              lyricsLightMode
                ? 'border-slate-200 bg-slate-50/90'
                : 'border-slate-800 bg-slate-950/90'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  Mobile Lyrics
                </span>
                {disconnected && (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-400">
                    Offline
                  </span>
                )}
              </div>
              <h1 className="mt-1 truncate text-lg font-bold">
                {state?.itemTitle || state?.logoTitle || 'Cuelia'}
              </h1>
              {state?.itemSubtitle && (
                <p className="truncate text-xs opacity-75">{state.itemSubtitle}</p>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                aria-label="A-"
                onClick={() => setLyricsFontScale((s) => Math.max(0.8, Number((s - 0.15).toFixed(2))))}
                className="rounded border border-slate-700/60 px-2.5 py-1.5 font-semibold hover:bg-slate-800/30"
              >
                A-
              </button>
              <button
                type="button"
                aria-label="A+"
                onClick={() => setLyricsFontScale((s) => Math.min(1.6, Number((s + 0.15).toFixed(2))))}
                className="rounded border border-slate-700/60 px-2.5 py-1.5 font-semibold hover:bg-slate-800/30"
              >
                A+
              </button>
              <button
                type="button"
                onClick={() => setLyricsLightMode((v) => !v)}
                className="rounded border border-slate-700/60 px-2.5 py-1.5 font-medium hover:bg-slate-800/30"
              >
                {lyricsLightMode ? '☾' : '☀'}
              </button>
            </div>
          </header>

          {state?.announcement?.active && state.announcement.text && (
            <div
              data-testid="lyrics-announcement-banner"
              className="mb-4 rounded-lg border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-300"
            >
              {state.announcement.text}
            </div>
          )}

          {hideLyrics || slides.length === 0 ? (
            <div className="flex min-h-[55vh] flex-col items-center justify-center rounded-2xl border border-slate-800/60 p-8 text-center">
              <p className="text-2xl font-semibold">
                {outputMode === 'logo' ? state?.logoTitle || 'Cuelia' : waitingLabel}
              </p>
            </div>
          ) : (
            <div className="space-y-3 pb-12">
              {slides.map((s, idx) => {
                const isCurrent = idx === activeIdx;
                return (
                  <article
                    key={s.id}
                    data-testid={isCurrent ? 'mobile-lyrics-active-slide' : undefined}
                    className={`rounded-xl border p-4 transition-all ${
                      isCurrent
                        ? lyricsLightMode
                          ? 'border-sky-600 bg-sky-50 shadow-md ring-2 ring-sky-500/40'
                          : 'border-sky-400 bg-sky-950/40 shadow-lg ring-1 ring-sky-400/50'
                        : lyricsLightMode
                          ? 'border-slate-200 bg-white opacity-80'
                          : 'border-slate-800/80 bg-slate-900/50 opacity-75'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider">
                      <span className="text-sky-400">{s.sectionLabel || `#${idx + 1}`}</span>
                      {isCurrent && (
                        <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                          LIVE · {idx + 1}/{slides.length}
                        </span>
                      )}
                    </div>
                    <p
                      style={{ fontSize: `${(1.2 * lyricsFontScale).toFixed(2)}rem` }}
                      className="whitespace-pre-line font-semibold leading-relaxed"
                    >
                      {s.text}
                    </p>
                    {showSubtitles && s.secondaryText && (
                      <p
                        data-testid={isCurrent ? 'mobile-lyrics-secondary-subtitle' : undefined}
                        style={{ fontSize: `${(0.98 * lyricsFontScale).toFixed(2)}rem` }}
                        className="mt-2 whitespace-pre-line border-t border-sky-500/20 pt-2 italic text-sky-400"
                      >
                        {s.secondaryText}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>
    );
  }

  if (profile === 'stage') {
    if (!hasActiveContent && !state?.stageMessage && !stageCountdown.active) {
      return (
        <main
          data-profile="stage"
          data-theme={activeTheme?.name ?? 'default'}
          className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-10 text-center text-white"
        >
          <p className="text-3xl font-medium text-slate-300">{waitingLabel}</p>
        </main>
      );
    }

    const stageFontStack = FONT_FAMILY_STACKS[stageStyle.fontFamily] ?? FONT_FAMILY_STACKS.sans;
    const stageFontWeight = FONT_WEIGHT_VALUES[stageStyle.fontWeight ?? 'bold'] ?? 700;
    const stageLetterSpacing = LETTER_SPACING_VALUES[stageStyle.letterSpacing ?? 'normal'];
    const stageFadeMs = stageStyle.fadeDurationMs ?? 300;

    return (
      <main
        data-profile="stage"
        data-theme={activeTheme?.name ?? 'default'}
        style={{
          ...buildBackgroundStyle(stageStyle),
          color: stageStyle.textColor,
          fontFamily: stageFontStack,
          padding: `${stageStyle.paddingPercent}%`,
        }}
        className="relative flex min-h-screen flex-col justify-between overflow-hidden"
      >
        {stageStyle.backgroundType === 'video' && stageStyle.backgroundImageUrl && (
          <>
            <video
              key={stageStyle.backgroundImageUrl}
              src={stageStyle.backgroundImageUrl}
              autoPlay
              loop
              muted
              playsInline
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-black"
              style={{ opacity: stageStyle.overlayOpacity }}
            />
          </>
        )}

        {stageStyle.backgroundType === 'image' && stageStyle.backgroundImageUrl && (
          <>
            <img
              src={stageStyle.backgroundImageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-black"
              style={{ opacity: stageStyle.overlayOpacity }}
            />
          </>
        )}

        {/* Top stage info bar */}
        <header className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4">
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">
              {state?.itemTitle || state?.logoTitle || 'Cuelia'}
            </p>
            {stageStyle.showReference && state?.itemSubtitle && (
              <p className="truncate text-sm opacity-75">{state.itemSubtitle}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm tabular-nums">
            {stageCountdown.active && state?.countdown?.showOnStage && (
              <span
                data-testid="stage-countdown-badge"
                className={`rounded-md border px-3 py-1 font-mono text-lg font-bold ${
                  stageCountdown.expired
                    ? 'border-red-400 bg-red-500/20 text-red-300'
                    : 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                }`}
              >
                {stageCountdown.label ? `${stageCountdown.label}: ` : ''}
                {stageCountdown.formatted}
              </span>
            )}
            <span
              className={
                outputMode === 'normal'
                  ? 'font-semibold text-emerald-400'
                  : 'font-semibold text-amber-400'
              }
            >
              {labels?.outputLabel ?? 'Output'}: {modeLabels[outputMode]}
            </span>
            {state && state.slides.length > 0 && (
              <span className="opacity-80">
                {state.slideIndex + 1} / {state.slides.length}
              </span>
            )}
            <span
              className="font-mono text-lg font-semibold"
              style={{ color: stageStyle.accentColor }}
            >
              {clock}
            </span>
          </div>
        </header>

        {/* Optional director stage alert */}
        {state?.stageMessage && (
          <div
            role="status"
            className="relative z-10 mt-4 rounded-md border border-amber-400/60 bg-amber-500/20 px-5 py-3 text-center text-xl font-semibold text-amber-200"
          >
            {state.stageMessage}
          </div>
        )}

        {/* Current slide (70% focus) */}
        <section
          className={`relative z-10 flex flex-1 flex-col justify-center py-6 ${TEXT_ALIGN_CLASSES[stageStyle.textAlign]}`}
        >
          {stageStyle.showSectionLabel && currentSlide?.sectionLabel && state?.itemKind !== 'countdown' && (
            <p
              className="mb-3 text-sm font-semibold tracking-wide"
              style={{ color: stageStyle.accentColor }}
            >
              {currentSlide.sectionLabel}
            </p>
          )}
          {state?.itemKind === 'countdown' ? (
            stageCountdown.active ? (
              <div className="flex flex-col items-center justify-center gap-2">
                {stageCountdown.label && (
                  <p className="text-lg font-semibold uppercase tracking-widest opacity-80">
                    {stageCountdown.label}
                  </p>
                )}
                <p
                  style={{ color: stageCountdown.expired ? '#f87171' : stageStyle.accentColor }}
                  className="font-mono text-6xl font-bold tabular-nums sm:text-7xl"
                >
                  {stageCountdown.formatted}
                </p>
              </div>
            ) : null
          ) : currentSlide?.imageUrl ? (
            <div className="flex max-h-[48vh] w-full items-center justify-center">
              <img
                src={currentSlide.imageUrl}
                alt={state?.itemTitle || currentSlide.sectionLabel || 'Image slide'}
                referrerPolicy="no-referrer"
                className={`max-h-[48vh] max-w-full rounded ${IMAGE_FIT_CLASSES[currentSlide.imageFit ?? 'contain']}`}
              />
            </div>
          ) : currentSlide?.videoUrl ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-white/15 bg-black/40 p-6">
              <p className="text-2xl font-bold">🎬 {state?.itemTitle || currentSlide.text}</p>
              <p className="text-sm opacity-75">
                {videoPlayback?.playing ? '▶ In riproduzione' : '⏸ In pausa'}
                {videoPlayback?.loop ? ' · 🔁 Loop' : ''}
              </p>
            </div>
          ) : currentSlide?.pdfUrl ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-white/15 bg-black/40 p-6">
              <p className="text-2xl font-bold">📄 {currentSlide.sectionLabel || state?.itemTitle}</p>
            </div>
          ) : currentSlide ? (
            <div className="space-y-3">
              <p
                style={{
                  fontSize: `${Math.max(1.5, 2.75 * stageStyle.fontSizeScale)}rem`,
                  lineHeight: stageStyle.lineHeight,
                  fontWeight: stageFontWeight,
                  fontStyle: stageStyle.fontItalic ? 'italic' : 'normal',
                  letterSpacing: stageLetterSpacing,
                  textShadow: stageStyle.textShadow ? '0 2px 12px rgba(0,0,0,0.65)' : 'none',
                  transitionDuration: `${stageFadeMs}ms`,
                }}
                className={`whitespace-pre-line transition-opacity ${
                  outputMode === 'normal' ? 'opacity-100' : 'opacity-45'
                }`}
              >
                {currentSlide.text}
              </p>
              {showSubtitles && currentSlide.secondaryText && (
                <p
                  data-testid="stage-secondary-subtitle"
                  style={{
                    fontSize: `${Math.max(1.15, 1.75 * stageStyle.fontSizeScale)}rem`,
                    color: stageStyle.accentColor,
                  }}
                  className="whitespace-pre-line italic opacity-90"
                >
                  {currentSlide.secondaryText}
                </p>
              )}
            </div>
          ) : (
            <p className="text-2xl opacity-60">{waitingLabel}</p>
          )}
        </section>

        {/* Next slide preview (30% bottom strip) */}
        <footer className="relative z-10 border-t border-white/15 pt-5">
          <div
            className="flex items-center justify-between gap-2 text-xs font-semibold tracking-wide"
            style={{ color: stageStyle.accentColor }}
          >
            <span>{labels?.nextSlideHeading ?? 'Next slide'}</span>
            {nextSlide?.sectionLabel && (
              <span className="opacity-75">{nextSlide.sectionLabel}</span>
            )}
          </div>
          <p className="mt-2 whitespace-pre-line text-xl leading-snug opacity-85 sm:text-2xl">
            {nextSlide ? nextSlide.text : (labels?.endOfItem ?? '—')}
          </p>
          {disconnected && labels?.reconnecting && (
            <p className="mt-3 text-xs text-amber-400">{labels.reconnecting}</p>
          )}
        </footer>
      </main>
    );
  }

  const effectiveAlign = activeTheme ? mainStyle.textAlign : layout.textAlign;
  const effectiveShowSection = activeTheme ? mainStyle.showSectionLabel : layout.showSectionLabel;
  const computedFontRem = BASE_FONT_REM[layout.fontSize] * mainStyle.fontSizeScale;
  const mainFontStack = FONT_FAMILY_STACKS[mainStyle.fontFamily] ?? FONT_FAMILY_STACKS.sans;
  const mainFontWeight = FONT_WEIGHT_VALUES[mainStyle.fontWeight ?? 'semibold'] ?? 600;
  const mainLetterSpacing = LETTER_SPACING_VALUES[mainStyle.letterSpacing ?? 'normal'];
  const mainVerticalClass = VERTICAL_ALIGN_CLASSES[mainStyle.verticalAlign ?? 'center'];
  const fadeDurationMs = Math.max(0, mainStyle.fadeDurationMs ?? 600);
  const transitionStyle: CSSProperties = {
    transitionProperty: 'opacity',
    transitionDuration: `${fadeDurationMs}ms`,
    transitionTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
  };

  // RF-11: Dedicated OBS Browser Source overlay output (/display/obs) with transparent background
  // for lower-third live camera compositing.
  if (profile === 'obs') {
    const showLowerThird =
      outputMode === 'normal' &&
      state?.itemKind !== 'countdown' &&
      Boolean(currentSlide) &&
      !currentSlide?.imageUrl &&
      !currentSlide?.videoUrl &&
      !currentSlide?.pdfUrl;

    return (
      <main
        data-profile="obs"
        data-mode={outputMode}
        data-theme={activeTheme?.name ?? 'default'}
        style={{
          backgroundColor: 'transparent',
          color: mainStyle.textColor,
          fontFamily: mainFontStack,
        }}
        className="relative flex min-h-screen w-full flex-col justify-end overflow-hidden bg-transparent p-8 sm:p-12"
      >
        <CountdownBadgeOverlay countdown={state?.countdown} accentColor={mainStyle.accentColor} />
        <AnnouncementBannerOverlay
          announcement={state?.announcement}
          accentColor={mainStyle.accentColor}
        />

        {/* Lower-third lyric/scripture card */}
        <div
          aria-hidden={!showLowerThird}
          style={transitionStyle}
          className={`mx-auto w-full max-w-5xl rounded-2xl border border-white/15 bg-slate-950/82 px-8 py-6 shadow-2xl backdrop-blur-md ${
            showLowerThird ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          {(effectiveShowSection && currentSlide?.sectionLabel) ||
          (mainStyle.showReference && state?.itemSubtitle) ? (
            <div className="mb-2 flex items-center justify-between gap-4 text-xs font-semibold uppercase tracking-wider">
              <span style={{ color: mainStyle.accentColor }}>
                {effectiveShowSection ? (currentSlide?.sectionLabel ?? '') : ''}
              </span>
              <span className="opacity-75">
                {mainStyle.showReference ? (state?.itemSubtitle ?? '') : ''}
              </span>
            </div>
          ) : null}
          <p
            style={{
              fontSize: `clamp(1.5rem, 3.1vw, ${(computedFontRem * 0.82).toFixed(2)}rem)`,
              lineHeight: mainStyle.lineHeight,
              fontWeight: mainFontWeight,
              fontStyle: mainStyle.fontItalic ? 'italic' : 'normal',
              letterSpacing: mainLetterSpacing,
              textShadow: mainStyle.textShadow ? '0 2px 12px rgba(0,0,0,0.85)' : 'none',
            }}
            className="whitespace-pre-line text-center"
          >
            {currentSlide?.text ?? ''}
          </p>
          {showSubtitles && currentSlide?.secondaryText && (
            <p
              data-testid="obs-secondary-subtitle"
              style={{
                fontSize: `clamp(1.1rem, 2.2vw, ${(computedFontRem * 0.56).toFixed(2)}rem)`,
                color: mainStyle.accentColor,
              }}
              className="mt-2 whitespace-pre-line text-center italic opacity-95"
            >
              {currentSlide.secondaryText}
            </p>
          )}
        </div>

        {/* Logo watermark bug in 'logo' mode */}
        <div
          aria-hidden={outputMode !== 'logo'}
          style={transitionStyle}
          className={`pointer-events-none absolute inset-x-0 bottom-12 flex justify-center ${
            outputMode === 'logo' ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="rounded-xl border border-white/15 bg-slate-950/85 px-8 py-4 shadow-2xl backdrop-blur-md">
            <p className="text-2xl font-semibold tracking-tight sm:text-4xl">
              {state?.logoTitle || 'Cuelia'}
            </p>
          </div>
        </div>
      </main>
    );
  }

  // Main audience projection output:
  // Persistent layered DOM structure so CSS opacity transitions (dissolvenza) and looping video backgrounds
  // continue seamlessly when switching between normal (lyrics), clear (background only), logo, and black.
  const effectiveVideoUrl =
    state?.backgroundVideoUrl ||
    (mainStyle.backgroundType === 'video' ? mainStyle.backgroundImageUrl : null) ||
    null;
  const effectiveImageUrl =
    !effectiveVideoUrl && mainStyle.backgroundType === 'image'
      ? mainStyle.backgroundImageUrl
      : null;

  const isStandaloneMediaSlide = Boolean(
    currentSlide?.imageUrl || currentSlide?.videoUrl || currentSlide?.pdfUrl,
  );

  return (
    <main
      data-profile="main"
      data-mode={outputMode}
      data-kind={
        currentSlide?.videoUrl
          ? 'video'
          : currentSlide?.pdfUrl
            ? 'presentation'
            : currentSlide?.imageUrl
              ? 'image'
              : undefined
      }
      data-theme={activeTheme?.name ?? 'default'}
      style={{
        ...buildBackgroundStyle(mainStyle),
        color: mainStyle.textColor,
        fontFamily: mainFontStack,
      }}
      className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden bg-black"
    >
      {/* Layer 0: Theme or Song Looping Background Video / Image + Readability Scrim */}
      {effectiveVideoUrl && !currentSlide?.videoUrl && !currentSlide?.pdfUrl && (
        <>
          <video
            key={effectiveVideoUrl}
            src={effectiveVideoUrl}
            autoPlay
            loop
            muted
            playsInline
            data-testid="main-background-video"
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 bg-black"
            style={{ opacity: mainStyle.overlayOpacity }}
          />
        </>
      )}

      {effectiveImageUrl && !currentSlide?.videoUrl && !currentSlide?.pdfUrl && (
        <>
          <img
            src={effectiveImageUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 bg-black"
            style={{ opacity: mainStyle.overlayOpacity }}
          />
        </>
      )}

      {/* Layer 1: Normal Slide Content (fades out on clear, logo, or black) */}
      <div
        aria-hidden={outputMode !== 'normal'}
        style={{
          ...transitionStyle,
          padding: isStandaloneMediaSlide ? undefined : `${mainStyle.paddingPercent}%`,
        }}
        className={`relative z-10 flex min-h-screen w-full flex-1 flex-col justify-between ${
          outputMode === 'normal' ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {currentSlide?.videoUrl ? (
          <div className="flex h-screen w-screen items-center justify-center overflow-hidden bg-black">
            <video
              ref={standaloneVideoRef}
              key={currentSlide.videoUrl}
              src={currentSlide.videoUrl}
              autoPlay
              playsInline
              data-testid="main-standalone-video"
              className={`h-full w-full ${IMAGE_FIT_CLASSES[currentSlide.imageFit ?? 'contain']}`}
            />
          </div>
        ) : currentSlide?.pdfUrl ? (
          <div className="flex h-screen w-screen items-center justify-center overflow-hidden bg-white">
            <iframe
              key={`${currentSlide.pdfUrl}#page=${currentSlide.pdfPage ?? 1}`}
              src={`${currentSlide.pdfUrl}#page=${currentSlide.pdfPage ?? 1}&view=Fit&toolbar=0&navpanes=0&scrollbar=0`}
              title={currentSlide.sectionLabel || state?.itemTitle || 'PDF Presentation'}
              data-testid="main-pdf-presentation"
              className="h-full w-full border-0"
            />
          </div>
        ) : currentSlide?.imageUrl ? (
          <div className="flex h-screen w-screen items-center justify-center overflow-hidden">
            <img
              src={currentSlide.imageUrl}
              alt={state?.itemTitle || currentSlide.sectionLabel || 'Projected image'}
              referrerPolicy="no-referrer"
              className={`h-full w-full ${IMAGE_FIT_CLASSES[currentSlide.imageFit ?? 'contain']}`}
            />
          </div>
        ) : state?.itemKind === 'countdown' ? null : (
          <>
            <div
              className="min-h-[1.5rem] text-sm font-medium"
              style={{ color: mainStyle.accentColor }}
            >
              {effectiveShowSection && currentSlide?.sectionLabel ? currentSlide.sectionLabel : ''}
            </div>

            <div
              className={`flex flex-1 flex-col ${mainVerticalClass} ${TEXT_ALIGN_CLASSES[effectiveAlign]}`}
            >
              {currentSlide ? (
                <div className="max-w-6xl space-y-4">
                  <p
                    style={{
                      fontSize: `clamp(1.75rem, 4.2vw, ${computedFontRem.toFixed(2)}rem)`,
                      lineHeight: mainStyle.lineHeight,
                      fontWeight: mainFontWeight,
                      fontStyle: mainStyle.fontItalic ? 'italic' : 'normal',
                      letterSpacing: mainLetterSpacing,
                      textShadow: mainStyle.textShadow ? '0 3px 18px rgba(0,0,0,0.75)' : 'none',
                    }}
                    className="whitespace-pre-line"
                  >
                    {currentSlide.text}
                  </p>
                  {showSubtitles && currentSlide.secondaryText && (
                    <p
                      data-testid="main-secondary-subtitle"
                      style={{
                        fontSize: `clamp(1.05rem, 2.2vw, ${(computedFontRem * 0.56).toFixed(2)}rem)`,
                        lineHeight: mainStyle.lineHeight,
                        color: mainStyle.accentColor,
                        textShadow: mainStyle.textShadow ? '0 2px 12px rgba(0,0,0,0.85)' : 'none',
                      }}
                      className="mt-3 whitespace-pre-line font-normal opacity-95"
                    >
                      {currentSlide.secondaryText}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-3xl font-medium opacity-70">{waitingLabel}</p>
              )}
            </div>

            <div className="min-h-[1.5rem] text-right text-base opacity-75">
              {mainStyle.showReference && currentSlide && state?.itemSubtitle
                ? state.itemSubtitle
                : ''}
            </div>
          </>
        )}
      </div>

      {/* RF-11 Overlays: Live Countdown & Announcement Banner */}
      <CountdownBadgeOverlay countdown={state?.countdown} accentColor={mainStyle.accentColor} />
      <AnnouncementBannerOverlay
        announcement={state?.announcement}
        accentColor={mainStyle.accentColor}
      />

      {/* Layer 2: Logo Overlay (fades in smoothly over background when outputMode === 'logo') */}
      <div
        aria-hidden={outputMode !== 'logo'}
        style={transitionStyle}
        className={`pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center p-12 text-center ${
          outputMode === 'logo' ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {state?.logoImageUrl ? (
          <img
            src={state.logoImageUrl}
            alt={state?.logoTitle || 'Logo'}
            referrerPolicy="no-referrer"
            className="max-h-[70%] max-w-[75%] object-contain drop-shadow-2xl"
          />
        ) : (
          <p
            style={{
              textShadow: mainStyle.textShadow ? '0 3px 18px rgba(0,0,0,0.75)' : 'none',
            }}
            className="text-4xl font-semibold tracking-tight sm:text-6xl"
          >
            {state?.logoTitle || 'Cuelia'}
          </p>
        )}
      </div>

      {/* Layer 3: Full Blackout Curtain (fades in smoothly over everything when outputMode === 'black') */}
      <div
        aria-hidden={outputMode !== 'black'}
        style={transitionStyle}
        className={`pointer-events-none absolute inset-0 z-30 bg-black ${
          outputMode === 'black' ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </main>
  );
}


