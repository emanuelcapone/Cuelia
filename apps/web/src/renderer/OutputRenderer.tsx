import { useEffect, useState, type CSSProperties } from 'react';
import {
  DEFAULT_MAIN_THEME_STYLE,
  DEFAULT_SLIDE_LAYOUT,
  DEFAULT_STAGE_THEME_STYLE,
  type ImageFitMode,
  type LiveOutputMode,
  type LiveStateSnapshot,
  type OutputProfile,
  type Slide,
  type SlideLayoutConfig,
  type ThemeFontFamily,
  type ThemeOutputStyle,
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

const FONT_FAMILY_STACKS: Record<ThemeFontFamily, string> = {
  sans: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  display: '"Trebuchet MS", "Arial Narrow", ui-sans-serif, system-ui, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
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

/** Pure rendering boundary for Main Display (audience) and Stage View (musicians/speakers). */
export function OutputRenderer({
  profile,
  state = null,
  slide = null,
  waitingLabel,
  labels,
  disconnected = false,
}: OutputRendererProps) {
  const clock = useStageClock(profile === 'stage');
  const layout = state?.layout ?? DEFAULT_SLIDE_LAYOUT;
  const outputMode: LiveOutputMode = state?.outputMode ?? 'normal';
  const currentSlide = state ? (state.slides[state.slideIndex] ?? null) : slide;
  const nextSlide = state ? (state.slides[state.slideIndex + 1] ?? null) : null;
  const hasActiveContent = Boolean(currentSlide) || outputMode !== 'normal';

  const activeTheme = state?.activeTheme ?? null;
  const mainStyle: ThemeOutputStyle = activeTheme?.mainStyle ?? DEFAULT_MAIN_THEME_STYLE;
  const stageStyle: ThemeOutputStyle = activeTheme?.stageStyle ?? DEFAULT_STAGE_THEME_STYLE;

  const modeLabels: Record<LiveOutputMode, string> = labels?.modes ?? {
    normal: 'LIVE',
    black: 'BLACK',
    clear: 'CLEAR',
    logo: 'LOGO',
  };

  if (profile === 'stage') {
    if (!hasActiveContent && !state?.stageMessage) {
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

    return (
      <main
        data-profile="stage"
        data-theme={activeTheme?.name ?? 'default'}
        style={{
          ...buildBackgroundStyle(stageStyle),
          color: stageStyle.textColor,
          fontFamily: FONT_FAMILY_STACKS[stageStyle.fontFamily],
          padding: `${stageStyle.paddingPercent}%`,
        }}
        className="relative flex min-h-screen flex-col justify-between overflow-hidden"
      >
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
          {stageStyle.showSectionLabel && currentSlide?.sectionLabel && (
            <p
              className="mb-3 text-sm font-semibold tracking-wide"
              style={{ color: stageStyle.accentColor }}
            >
              {currentSlide.sectionLabel}
            </p>
          )}
          {currentSlide?.imageUrl ? (
            <div className="flex max-h-[48vh] w-full items-center justify-center">
              <img
                src={currentSlide.imageUrl}
                alt={state?.itemTitle || currentSlide.sectionLabel || 'Image slide'}
                referrerPolicy="no-referrer"
                className={`max-h-[48vh] max-w-full rounded ${IMAGE_FIT_CLASSES[currentSlide.imageFit ?? 'contain']}`}
              />
            </div>
          ) : currentSlide ? (
            <p
              style={{
                fontSize: `${Math.max(1.5, 2.75 * stageStyle.fontSizeScale)}rem`,
                lineHeight: stageStyle.lineHeight,
                textShadow: stageStyle.textShadow ? '0 2px 12px rgba(0,0,0,0.65)' : 'none',
              }}
              className={`whitespace-pre-line font-bold ${
                outputMode === 'normal' ? 'opacity-100' : 'opacity-50'
              }`}
            >
              {currentSlide.text}
            </p>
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

  // Main audience projection output (pitch-black / theme background, zero UI chrome)
  if (outputMode === 'black') {
    return (
      <main
        data-profile="main"
        data-mode="black"
        data-theme={activeTheme?.name ?? 'default'}
        className="min-h-screen bg-black"
      />
    );
  }

  if (outputMode === 'clear') {
    return (
      <main
        data-profile="main"
        data-mode="clear"
        data-theme={activeTheme?.name ?? 'default'}
        style={buildBackgroundStyle(mainStyle)}
        className="relative min-h-screen overflow-hidden"
      >
        {mainStyle.backgroundType === 'image' && mainStyle.backgroundImageUrl && (
          <>
            <img
              src={mainStyle.backgroundImageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-black"
              style={{ opacity: mainStyle.overlayOpacity }}
            />
          </>
        )}
      </main>
    );
  }

  if (outputMode === 'logo') {
    return (
      <main
        data-profile="main"
        data-mode="logo"
        data-theme={activeTheme?.name ?? 'default'}
        style={{
          ...buildBackgroundStyle(mainStyle),
          color: mainStyle.textColor,
          fontFamily: FONT_FAMILY_STACKS[mainStyle.fontFamily],
        }}
        className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden p-12 text-center"
      >
        {mainStyle.backgroundType === 'image' && mainStyle.backgroundImageUrl && (
          <>
            <img
              src={mainStyle.backgroundImageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-black"
              style={{ opacity: mainStyle.overlayOpacity }}
            />
          </>
        )}
        <p className="relative z-10 text-4xl font-semibold tracking-tight sm:text-6xl">
          {state?.logoTitle || 'Cuelia'}
        </p>
      </main>
    );
  }

  // Dedicated full-screen Image slide projection (RF-08) without distortion
  if (currentSlide?.imageUrl) {
    return (
      <main
        data-profile="main"
        data-mode="normal"
        data-kind="image"
        data-theme={activeTheme?.name ?? 'default'}
        className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-black"
      >
        <img
          src={currentSlide.imageUrl}
          alt={state?.itemTitle || currentSlide.sectionLabel || 'Projected image'}
          referrerPolicy="no-referrer"
          className={`h-full w-full ${IMAGE_FIT_CLASSES[currentSlide.imageFit ?? 'contain']}`}
        />
      </main>
    );
  }

  const effectiveAlign = activeTheme ? mainStyle.textAlign : layout.textAlign;
  const effectiveShowSection = activeTheme ? mainStyle.showSectionLabel : layout.showSectionLabel;
  const computedFontRem = BASE_FONT_REM[layout.fontSize] * mainStyle.fontSizeScale;

  return (
    <main
      data-profile="main"
      data-mode="normal"
      data-theme={activeTheme?.name ?? 'default'}
      style={{
        ...buildBackgroundStyle(mainStyle),
        color: mainStyle.textColor,
        fontFamily: FONT_FAMILY_STACKS[mainStyle.fontFamily],
        padding: `${mainStyle.paddingPercent}%`,
      }}
      className="relative flex min-h-screen flex-col justify-between overflow-hidden"
    >
      {mainStyle.backgroundType === 'image' && mainStyle.backgroundImageUrl && (
        <>
          <img
            src={mainStyle.backgroundImageUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-black"
            style={{ opacity: mainStyle.overlayOpacity }}
          />
        </>
      )}

      <div
        className="relative z-10 min-h-[1.5rem] text-sm font-medium"
        style={{ color: mainStyle.accentColor }}
      >
        {effectiveShowSection && currentSlide?.sectionLabel ? currentSlide.sectionLabel : ''}
      </div>

      <div className={`relative z-10 flex flex-1 flex-col justify-center ${TEXT_ALIGN_CLASSES[effectiveAlign]}`}>
        {currentSlide ? (
          <p
            style={{
              fontSize: `clamp(1.75rem, 4.2vw, ${computedFontRem.toFixed(2)}rem)`,
              lineHeight: mainStyle.lineHeight,
              textShadow: mainStyle.textShadow ? '0 3px 18px rgba(0,0,0,0.75)' : 'none',
            }}
            className="max-w-6xl whitespace-pre-line font-semibold tracking-tight"
          >
            {currentSlide.text}
          </p>
        ) : (
          <p className="text-3xl font-medium opacity-70">{waitingLabel}</p>
        )}
      </div>

      <div className="relative z-10 min-h-[1.5rem] text-right text-base opacity-75">
        {mainStyle.showReference && currentSlide && state?.itemSubtitle ? state.itemSubtitle : ''}
      </div>
    </main>
  );
}
