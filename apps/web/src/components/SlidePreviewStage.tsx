import type { ImageFitMode, Slide, SlideLayoutConfig } from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';

interface SlidePreviewStageProps {
  t: Messages;
  slides: Slide[];
  layout: SlideLayoutConfig;
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  title?: string;
  subtitle?: string;
  backgroundVideoUrl?: string | null;
}

const FONT_SIZE_CLASSES: Record<SlideLayoutConfig['fontSize'], string> = {
  sm: 'text-sm sm:text-base',
  md: 'text-base sm:text-lg',
  lg: 'text-lg sm:text-2xl',
  xl: 'text-xl sm:text-3xl',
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

export function SlidePreviewStage({
  t,
  slides,
  layout,
  activeIndex,
  onSelectIndex,
  title,
  subtitle,
  backgroundVideoUrl,
}: SlidePreviewStageProps) {
  const safeIndex =
    slides.length > 0 ? Math.min(Math.max(0, activeIndex), slides.length - 1) : 0;
  const activeSlide = slides[safeIndex] ?? null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h4 className="text-sm font-semibold">{t.slidePreviewHeading}</h4>
          <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {slides.length} {t.slideCountLabel}
          </span>
        </div>

        {slides.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={safeIndex <= 0}
              onClick={() => onSelectIndex(Math.max(0, safeIndex - 1))}
              className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t.slidePrev}
            </button>
            <span className="min-w-[3.5rem] text-center font-medium tabular-nums text-slate-700 dark:text-slate-200">
              {safeIndex + 1} / {slides.length}
            </span>
            <button
              type="button"
              disabled={safeIndex >= slides.length - 1}
              onClick={() => onSelectIndex(Math.min(slides.length - 1, safeIndex + 1))}
              className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t.slideNext}
            </button>
          </div>
        )}
      </div>

      {/* 16:9 dark projection canvas */}
      <div
        aria-label={t.slidePreviewHeading}
        className="relative flex aspect-video w-full flex-col justify-between overflow-hidden rounded-lg border border-slate-800 bg-slate-950 p-5 text-white sm:p-8"
      >
        {backgroundVideoUrl &&
          !activeSlide?.imageUrl &&
          !activeSlide?.videoUrl &&
          !activeSlide?.pdfUrl && (
            <>
              <video
                key={backgroundVideoUrl}
                src={backgroundVideoUrl}
                autoPlay
                loop
                muted
                playsInline
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-slate-950/45" />
            </>
          )}
        {activeSlide?.imageUrl ? (
          <>
            <img
              src={activeSlide.imageUrl}
              alt={activeSlide.text || title || ''}
              referrerPolicy="no-referrer"
              className={`absolute inset-0 h-full w-full ${IMAGE_FIT_CLASSES[activeSlide.imageFit ?? 'contain']}`}
            />
            {layout.showSectionLabel && (activeSlide.sectionLabel || title) && (
              <div className="relative z-10 flex items-center justify-between text-xs text-white drop-shadow">
                <span className="rounded bg-black/55 px-2 py-0.5">
                  {activeSlide.sectionLabel ?? title}
                </span>
                <span className="rounded bg-black/55 px-2 py-0.5 tabular-nums">
                  {safeIndex + 1}/{slides.length}
                </span>
              </div>
            )}
          </>
        ) : activeSlide?.videoUrl ? (
          <>
            <video
              key={activeSlide.videoUrl}
              src={activeSlide.videoUrl}
              controls
              muted
              playsInline
              className={`absolute inset-0 h-full w-full ${IMAGE_FIT_CLASSES[activeSlide.imageFit ?? 'contain']}`}
            />
            {layout.showSectionLabel && (activeSlide.sectionLabel || title) && (
              <div className="pointer-events-none relative z-10 flex items-center justify-between text-xs text-white drop-shadow">
                <span className="rounded bg-black/55 px-2 py-0.5">
                  {activeSlide.sectionLabel ?? title}
                </span>
                <span className="rounded bg-black/55 px-2 py-0.5 tabular-nums">
                  {safeIndex + 1}/{slides.length}
                </span>
              </div>
            )}
          </>
        ) : activeSlide?.pdfUrl ? (
          <>
            <iframe
              key={`${activeSlide.pdfUrl}#page=${activeSlide.pdfPage ?? 1}`}
              src={`${activeSlide.pdfUrl}#page=${activeSlide.pdfPage ?? 1}&view=Fit&toolbar=0&navpanes=0`}
              title={activeSlide.text || title || 'PDF'}
              className="absolute inset-0 h-full w-full border-0 bg-white"
            />
            <div className="pointer-events-none relative z-10 flex items-center justify-between text-xs text-white drop-shadow">
              <span className="rounded bg-black/65 px-2 py-0.5">
                {activeSlide.sectionLabel ?? title}
              </span>
              <span className="rounded bg-black/65 px-2 py-0.5 tabular-nums">
                {safeIndex + 1}/{slides.length}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="relative z-10 flex min-h-[1.25rem] items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                {layout.showSectionLabel ? (activeSlide?.sectionLabel ?? title ?? '') : ''}
              </span>
              {activeSlide && (
                <span className="tabular-nums text-slate-400">
                  {safeIndex + 1}/{slides.length}
                </span>
              )}
            </div>

            <div
              className={`relative z-10 flex flex-1 flex-col justify-center overflow-hidden ${TEXT_ALIGN_CLASSES[layout.textAlign]}`}
            >
              {activeSlide ? (
                <div className="max-w-full space-y-2">
                  <p
                    className={`max-w-full whitespace-pre-line font-semibold leading-snug tracking-tight text-white drop-shadow ${FONT_SIZE_CLASSES[layout.fontSize]}`}
                  >
                    {activeSlide.text}
                  </p>
                  {activeSlide.secondaryText && (
                    <p
                      data-testid="preview-secondary-subtitle"
                      className="max-w-full whitespace-pre-line text-xs italic leading-snug text-sky-300/95 drop-shadow sm:text-sm"
                    >
                      {activeSlide.secondaryText}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-400">{t.slideNoSlides}</p>
              )}
            </div>

            <div className="relative z-10 min-h-[1.25rem] truncate text-right text-xs text-slate-300">
              {subtitle?.trim() ? subtitle : ''}
            </div>
          </>
        )}
      </div>

      {/* Clickable thumbnail strip */}
      {slides.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {slides.map((slide, idx) => {
            const selected = idx === safeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => onSelectIndex(idx)}
                className={`flex flex-col justify-between rounded-md border p-2.5 text-left transition-colors ${
                  selected
                    ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500 dark:bg-sky-950/50'
                    : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span className="truncate">{slide.sectionLabel ?? title ?? ''}</span>
                  <span className="shrink-0 tabular-nums">#{idx + 1}</span>
                </div>
                {slide.imageUrl ? (
                  <div className="mt-1.5 aspect-video w-full overflow-hidden rounded bg-slate-950">
                    <img
                      src={slide.imageUrl}
                      alt={slide.text || title || ''}
                      referrerPolicy="no-referrer"
                      className={`h-full w-full ${IMAGE_FIT_CLASSES[slide.imageFit ?? 'contain']}`}
                    />
                  </div>
                ) : slide.videoUrl ? (
                  <div className="mt-1.5 aspect-video w-full overflow-hidden rounded bg-slate-950">
                    <video
                      src={slide.videoUrl}
                      muted
                      playsInline
                      className={`h-full w-full ${IMAGE_FIT_CLASSES[slide.imageFit ?? 'contain']}`}
                    />
                  </div>
                ) : (
                  <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-xs leading-snug text-slate-800 dark:text-slate-200">
                    {slide.text}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
