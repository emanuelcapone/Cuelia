import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  DEFAULT_MAIN_THEME_STYLE,
  DEFAULT_STAGE_THEME_STYLE,
  THEME_BACKGROUND_TYPES,
  THEME_FONT_FAMILIES,
  type MediaAsset,
  type PresentationTheme,
  type SlideTextAlign,
  type ThemeBackgroundType,
  type ThemeFontFamily,
  type ThemeOutputStyle,
} from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import { listMediaAssets } from '../lib/media-api';
import {
  createTheme,
  deleteTheme,
  listThemes,
  setDefaultTheme,
  updateTheme,
} from '../lib/themes-api';

interface ThemesPanelProps {
  t: Messages;
  workspaceId: string;
  canWrite: boolean;
}

interface ThemeDraft {
  id: string | null;
  version: number | null;
  isDefault: boolean;
  name: string;
  mainStyle: ThemeOutputStyle;
  stageStyle: ThemeOutputStyle;
}

const FONT_STACKS: Record<ThemeFontFamily, string> = {
  sans: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
  serif: 'ui-serif, Georgia, Cambria, serif',
  display: '"Trebuchet MS", ui-sans-serif, system-ui, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, monospace',
};

function createEmptyDraft(): ThemeDraft {
  return {
    id: null,
    version: null,
    isDefault: false,
    name: '',
    mainStyle: { ...DEFAULT_MAIN_THEME_STYLE },
    stageStyle: { ...DEFAULT_STAGE_THEME_STYLE },
  };
}

function themeToDraft(item: PresentationTheme): ThemeDraft {
  return {
    id: item.id,
    version: item.version,
    isDefault: item.isDefault,
    name: item.name,
    mainStyle: { ...DEFAULT_MAIN_THEME_STYLE, ...item.mainStyle },
    stageStyle: { ...DEFAULT_STAGE_THEME_STYLE, ...item.stageStyle },
  };
}

function MiniThemePreview({
  title,
  style,
  mediaAssets,
  sampleText,
  sampleRef,
}: {
  title: string;
  style: ThemeOutputStyle;
  mediaAssets: MediaAsset[];
  sampleText: string;
  sampleRef: string;
}) {
  const bgAsset =
    style.backgroundType === 'image' && style.backgroundImageId
      ? mediaAssets.find((m) => m.id === style.backgroundImageId)
      : null;

  const bgCss =
    style.backgroundType === 'gradient'
      ? { backgroundImage: `linear-gradient(160deg, ${style.backgroundColor} 0%, ${style.backgroundGradientEnd} 100%)` }
      : { backgroundColor: style.backgroundColor };

  const alignClass =
    style.textAlign === 'left'
      ? 'items-start text-left'
      : style.textAlign === 'right'
        ? 'items-end text-right'
        : 'items-center text-center';

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{title}</p>
      <div
        style={{
          ...bgCss,
          color: style.textColor,
          fontFamily: FONT_STACKS[style.fontFamily],
          padding: `${style.paddingPercent}%`,
        }}
        className="relative flex aspect-video w-full flex-col justify-between overflow-hidden rounded-md border border-slate-700"
      >
        {bgAsset && (
          <>
            <img
              src={bgAsset.url}
              alt=""
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-black"
              style={{ opacity: style.overlayOpacity }}
            />
          </>
        )}
        <div
          className="relative z-10 min-h-[1rem] text-[10px] font-semibold"
          style={{ color: style.accentColor }}
        >
          {style.showSectionLabel ? 'Strofa 1' : ''}
        </div>
        <div className={`relative z-10 flex flex-1 flex-col justify-center ${alignClass}`}>
          <p
            style={{
              fontSize: `${Math.max(0.75, 1.05 * style.fontSizeScale)}rem`,
              lineHeight: style.lineHeight,
              textShadow: style.textShadow ? '0 2px 10px rgba(0,0,0,0.75)' : 'none',
            }}
            className="whitespace-pre-line font-semibold"
          >
            {sampleText}
          </p>
        </div>
        <div className="relative z-10 min-h-[1rem] text-right text-[10px] opacity-75">
          {style.showReference ? sampleRef : ''}
        </div>
      </div>
    </div>
  );
}

function OutputStyleEditor({
  prefix,
  heading,
  style,
  mediaAssets,
  disabled,
  t,
  onChange,
}: {
  prefix: 'main' | 'stage';
  heading: string;
  style: ThemeOutputStyle;
  mediaAssets: MediaAsset[];
  disabled: boolean;
  t: Messages;
  onChange: (patch: Partial<ThemeOutputStyle>) => void;
}) {
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800"
    >
      <legend className="px-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
        {heading}
      </legend>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${prefix}-bg-type`} className="block text-xs font-medium">
            {t.themeBackgroundTypeLabel}
          </label>
          <select
            id={`${prefix}-bg-type`}
            value={style.backgroundType}
            onChange={(e) => onChange({ backgroundType: e.target.value as ThemeBackgroundType })}
            className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
          >
            {THEME_BACKGROUND_TYPES.map((bgType) => (
              <option key={bgType} value={bgType}>
                {t.themeBackgroundTypes[bgType]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${prefix}-font`} className="block text-xs font-medium">
            {t.themeFontFamilyLabel}
          </label>
          <select
            id={`${prefix}-font`}
            value={style.fontFamily}
            onChange={(e) => onChange({ fontFamily: e.target.value as ThemeFontFamily })}
            className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
          >
            {THEME_FONT_FAMILIES.map((ff) => (
              <option key={ff} value={ff}>
                {t.themeFontFamilies[ff]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${prefix}-bg-color`} className="block text-xs font-medium">
            {t.themeBgColorLabel}
          </label>
          <div className="flex items-center gap-2">
            <input
              id={`${prefix}-bg-color`}
              type="color"
              value={style.backgroundColor}
              onChange={(e) => onChange({ backgroundColor: e.target.value })}
              className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
            />
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {style.backgroundColor}
            </span>
          </div>
        </div>

        {style.backgroundType === 'gradient' && (
          <div className="space-y-1">
            <label htmlFor={`${prefix}-bg-end`} className="block text-xs font-medium">
              {t.themeBgGradientEndLabel}
            </label>
            <div className="flex items-center gap-2">
              <input
                id={`${prefix}-bg-end`}
                type="color"
                value={style.backgroundGradientEnd}
                onChange={(e) => onChange({ backgroundGradientEnd: e.target.value })}
                className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
              />
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {style.backgroundGradientEnd}
              </span>
            </div>
          </div>
        )}

        {style.backgroundType === 'image' && (
          <>
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor={`${prefix}-bg-img`} className="block text-xs font-medium">
                {t.themeBgImageLabel}
              </label>
              <select
                id={`${prefix}-bg-img`}
                value={style.backgroundImageId ?? ''}
                onChange={(e) => onChange({ backgroundImageId: e.target.value || null })}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
              >
                <option value="">{t.themeBgImageNone}</option>
                {mediaAssets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.title} ({asset.fileName})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor={`${prefix}-overlay`} className="block text-xs font-medium">
                {t.themeOverlayOpacityLabel}: {Math.round(style.overlayOpacity * 100)}%
              </label>
              <input
                id={`${prefix}-overlay`}
                type="range"
                min={0}
                max={0.85}
                step={0.05}
                value={style.overlayOpacity}
                onChange={(e) => onChange({ overlayOpacity: Number(e.target.value) })}
                className="w-full"
              />
            </div>
          </>
        )}

        <div className="space-y-1">
          <label htmlFor={`${prefix}-text-color`} className="block text-xs font-medium">
            {t.themeTextColorLabel}
          </label>
          <div className="flex items-center gap-2">
            <input
              id={`${prefix}-text-color`}
              type="color"
              value={style.textColor}
              onChange={(e) => onChange({ textColor: e.target.value })}
              className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
            />
            <span className="font-mono text-xs tabular-nums text-slate-500">{style.textColor}</span>
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${prefix}-accent-color`} className="block text-xs font-medium">
            {t.themeAccentColorLabel}
          </label>
          <div className="flex items-center gap-2">
            <input
              id={`${prefix}-accent-color`}
              type="color"
              value={style.accentColor}
              onChange={(e) => onChange({ accentColor: e.target.value })}
              className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
            />
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {style.accentColor}
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${prefix}-align`} className="block text-xs font-medium">
            {t.slideAlignLabel}
          </label>
          <select
            id={`${prefix}-align`}
            value={style.textAlign}
            onChange={(e) => onChange({ textAlign: e.target.value as SlideTextAlign })}
            className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
          >
            <option value="left">{t.slideAlignOptions.left}</option>
            <option value="center">{t.slideAlignOptions.center}</option>
            <option value="right">{t.slideAlignOptions.right}</option>
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${prefix}-scale`} className="block text-xs font-medium tabular-nums">
            {t.themeFontScaleLabel}: {Math.round(style.fontSizeScale * 100)}%
          </label>
          <input
            id={`${prefix}-scale`}
            type="range"
            min={0.75}
            max={1.5}
            step={0.05}
            value={style.fontSizeScale}
            onChange={(e) => onChange({ fontSizeScale: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={`${prefix}-padding`} className="block text-xs font-medium tabular-nums">
            {t.themePaddingLabel}: {style.paddingPercent}%
          </label>
          <input
            id={`${prefix}-padding`}
            type="range"
            min={2}
            max={14}
            step={1}
            value={style.paddingPercent}
            onChange={(e) => onChange({ paddingPercent: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={`${prefix}-lineheight`} className="block text-xs font-medium tabular-nums">
            {t.themeLineHeightLabel}: {style.lineHeight.toFixed(2)}
          </label>
          <input
            id={`${prefix}-lineheight`}
            type="range"
            min={1.0}
            max={1.8}
            step={0.05}
            value={style.lineHeight}
            onChange={(e) => onChange({ lineHeight: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-4 pt-1 text-xs">
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={style.textShadow}
            onChange={(e) => onChange({ textShadow: e.target.checked })}
          />
          {t.themeTextShadowLabel}
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={style.showSectionLabel}
            onChange={(e) => onChange({ showSectionLabel: e.target.checked })}
          />
          {t.slideShowSectionLabel}
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={style.showReference}
            onChange={(e) => onChange({ showReference: e.target.checked })}
          />
          {t.themeShowReferenceLabel}
        </label>
      </div>
    </fieldset>
  );
}

export function ThemesPanel({ t, workspaceId, canWrite }: ThemesPanelProps) {
  const [themes, setThemes] = useState<PresentationTheme[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<ThemeDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [themeList, mediaList] = await Promise.all([
        listThemes(workspaceId),
        listMediaAssets(workspaceId),
      ]);
      setThemes(themeList);
      setMediaAssets(mediaList);
      setDraft((current) => {
        if (current && current.id) {
          const match = themeList.find((item) => item.id === current.id);
          return match ? themeToDraft(match) : themeList[0] ? themeToDraft(themeList[0]) : null;
        }
        return current ?? (themeList[0] ? themeToDraft(themeList[0]) : null);
      });
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    } finally {
      setLoading(false);
    }
  }, [workspaceId, t.genericError]);

  useEffect(() => {
    setDraft(null);
    setFeedback(null);
    void loadData();
  }, [loadData]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !canWrite || !draft.name.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const saved =
        draft.id && draft.version !== null
          ? await updateTheme(draft.id, draft.version, {
              name: draft.name.trim(),
              isDefault: draft.isDefault,
              mainStyle: draft.mainStyle,
              stageStyle: draft.stageStyle,
            })
          : await createTheme(workspaceId, {
              name: draft.name.trim(),
              isDefault: draft.isDefault,
              mainStyle: draft.mainStyle,
              stageStyle: draft.stageStyle,
            });
      setDraft(themeToDraft(saved));
      setFeedback({ kind: 'ok', text: t.themeSavedFeedback });
      const refreshed = await listThemes(workspaceId);
      setThemes(refreshed);
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    } finally {
      setSaving(false);
    }
  }

  async function handleMakeDefault() {
    if (!draft?.id || !canWrite) return;
    setFeedback(null);
    try {
      const updated = await setDefaultTheme(draft.id);
      setDraft(themeToDraft(updated));
      setThemes(await listThemes(workspaceId));
      setFeedback({ kind: 'ok', text: t.themeSavedFeedback });
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  async function handleDelete() {
    if (!draft?.id || !canWrite) return;
    setFeedback(null);
    try {
      await deleteTheme(draft.id);
      const refreshed = await listThemes(workspaceId);
      setThemes(refreshed);
      setDraft(refreshed[0] ? themeToDraft(refreshed[0]) : null);
      setFeedback({ kind: 'ok', text: t.themeDeletedFeedback });
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  return (
    <div className="space-y-4">
      {!canWrite && (
        <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          {t.themeReadOnlyNotice}
        </p>
      )}

      {feedback && (
        <p
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-md border px-3 py-2 text-sm ${
            feedback.kind === 'ok'
              ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-red-400/50 bg-red-500/10 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]">
        {/* Left theme list */}
        <aside className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{t.themesHeading}</h2>
            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  setDraft(createEmptyDraft());
                  setFeedback(null);
                }}
                className="whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                {t.themesNewButton}
              </button>
            )}
          </div>

          {loading ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.loading}</p>
          ) : themes.length === 0 ? (
            <div className="space-y-1.5 py-4 text-xs text-slate-500 dark:text-slate-400">
              <p className="font-medium text-slate-700 dark:text-slate-200">{t.themesEmptyTitle}</p>
              <p>{t.themesEmptyDescription}</p>
            </div>
          ) : (
            <ul className="space-y-1">
              {themes.map((item) => {
                const selected = draft?.id === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(themeToDraft(item));
                        setFeedback(null);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                        selected
                          ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40'
                          : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate font-medium">{item.name}</span>
                      {item.isDefault && (
                        <span className="shrink-0 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          {t.themeDefaultLabel}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Right theme editor & dual Main/Stage preview */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {!draft ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm font-medium">{t.themesEmptyTitle}</p>
              <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
                {t.themesEmptyDescription}
              </p>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setDraft(createEmptyDraft())}
                  className="rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  {t.themesNewButton}
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div className="min-w-[220px] flex-1 space-y-1">
                  <label htmlFor="theme-name" className="block text-xs font-semibold">
                    {t.themeNameLabel}
                  </label>
                  <input
                    id="theme-name"
                    type="text"
                    required
                    disabled={!canWrite}
                    placeholder={t.themeNamePlaceholder}
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
                  />
                </div>

                {canWrite && (
                  <div className="flex flex-wrap items-center gap-2">
                    {draft.id && !draft.isDefault && (
                      <button
                        type="button"
                        onClick={() => void handleMakeDefault()}
                        className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        {t.themeSetDefaultButton}
                      </button>
                    )}
                    {draft.id && (
                      <button
                        type="button"
                        onClick={() => void handleDelete()}
                        className="rounded-md border border-red-400/50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-500/10 dark:text-red-300"
                      >
                        {t.themeDeleteButton}
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                    >
                      {t.themeSaveButton}
                    </button>
                  </div>
                )}
              </div>

              {/* Dual 16:9 side-by-side preview showing distinct Main vs Stage styling */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <MiniThemePreview
                  title={t.main}
                  style={draft.mainStyle}
                  mediaAssets={mediaAssets}
                  sampleText={t.themeSampleText}
                  sampleRef={t.themeSampleReference}
                />
                <MiniThemePreview
                  title={t.stage}
                  style={draft.stageStyle}
                  mediaAssets={mediaAssets}
                  sampleText={t.themeSampleText}
                  sampleRef={t.themeSampleReference}
                />
              </div>

              {/* Separate Main & Stage style editors */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <OutputStyleEditor
                  prefix="main"
                  heading={t.themeMainOutputHeading}
                  style={draft.mainStyle}
                  mediaAssets={mediaAssets}
                  disabled={!canWrite}
                  t={t}
                  onChange={(patch) =>
                    setDraft({ ...draft, mainStyle: { ...draft.mainStyle, ...patch } })
                  }
                />
                <OutputStyleEditor
                  prefix="stage"
                  heading={t.themeStageOutputHeading}
                  style={draft.stageStyle}
                  mediaAssets={mediaAssets}
                  disabled={!canWrite}
                  t={t}
                  onChange={(patch) =>
                    setDraft({ ...draft, stageStyle: { ...draft.stageStyle, ...patch } })
                  }
                />
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
