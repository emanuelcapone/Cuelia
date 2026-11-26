import {
  DEFAULT_MAIN_THEME_STYLE,
  DEFAULT_STAGE_THEME_STYLE,
  isThemeBackgroundType,
  isThemeFontFamily,
  isThemeFontWeight,
  isThemeLetterSpacing,
  isThemeVerticalAlign,
  type SlideTextAlign,
  type ThemeOutputStyle,
} from '../../../../../packages/contracts/src/index.js';

export interface ValidatedThemeData {
  name: string;
  isDefault: boolean;
  mainStyle: ThemeOutputStyle;
  stageStyle: ThemeOutputStyle;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_ALIGN = new Set<SlideTextAlign>(['left', 'center', 'right']);

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      out += value[i];
    }
  }
  return out.trim().slice(0, maxLength);
}

function cleanColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function validateThemeOutputStyle(
  raw: unknown,
  fallback: ThemeOutputStyle,
): ThemeOutputStyle {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  const backgroundType = isThemeBackgroundType(obj.backgroundType)
    ? obj.backgroundType
    : fallback.backgroundType;

  const rawImageId =
    typeof obj.backgroundImageId === 'string'
      ? cleanText(obj.backgroundImageId, 64).replace(/[^a-zA-Z0-9_-]/g, '')
      : '';
  const backgroundImageId =
    (backgroundType === 'image' || backgroundType === 'video') && rawImageId.length > 0
      ? rawImageId
      : null;

  const textAlign =
    typeof obj.textAlign === 'string' && VALID_ALIGN.has(obj.textAlign as SlideTextAlign)
      ? (obj.textAlign as SlideTextAlign)
      : fallback.textAlign;

  const rawFade =
    typeof obj.fadeDurationMs === 'number' && Number.isFinite(obj.fadeDurationMs)
      ? Math.round(clampNumber(obj.fadeDurationMs, 0, 2000, fallback.fadeDurationMs ?? 600))
      : (fallback.fadeDurationMs ?? 600);

  return {
    backgroundType:
      (backgroundType === 'image' || backgroundType === 'video') && !backgroundImageId
        ? 'solid'
        : backgroundType,
    backgroundColor: cleanColor(obj.backgroundColor, fallback.backgroundColor),
    backgroundGradientEnd: cleanColor(obj.backgroundGradientEnd, fallback.backgroundGradientEnd),
    backgroundImageId,
    backgroundImageUrl: null,
    overlayOpacity: Number(clampNumber(obj.overlayOpacity, 0, 0.9, fallback.overlayOpacity).toFixed(2)),
    textColor: cleanColor(obj.textColor, fallback.textColor),
    accentColor: cleanColor(obj.accentColor, fallback.accentColor),
    fontFamily: isThemeFontFamily(obj.fontFamily) ? obj.fontFamily : fallback.fontFamily,
    fontSizeScale: Number(clampNumber(obj.fontSizeScale, 0.7, 1.6, fallback.fontSizeScale).toFixed(2)),
    lineHeight: Number(clampNumber(obj.lineHeight, 1.0, 2.0, fallback.lineHeight).toFixed(2)),
    paddingPercent: Math.round(clampNumber(obj.paddingPercent, 2, 16, fallback.paddingPercent)),
    textAlign,
    textShadow: typeof obj.textShadow === 'boolean' ? obj.textShadow : fallback.textShadow,
    showSectionLabel:
      typeof obj.showSectionLabel === 'boolean' ? obj.showSectionLabel : fallback.showSectionLabel,
    showReference:
      typeof obj.showReference === 'boolean' ? obj.showReference : fallback.showReference,
    fontWeight: isThemeFontWeight(obj.fontWeight)
      ? obj.fontWeight
      : (fallback.fontWeight ?? 'semibold'),
    fontItalic:
      typeof obj.fontItalic === 'boolean' ? obj.fontItalic : (fallback.fontItalic ?? false),
    letterSpacing: isThemeLetterSpacing(obj.letterSpacing)
      ? obj.letterSpacing
      : (fallback.letterSpacing ?? 'normal'),
    verticalAlign: isThemeVerticalAlign(obj.verticalAlign)
      ? obj.verticalAlign
      : (fallback.verticalAlign ?? 'center'),
    fadeDurationMs: rawFade,
  };
}

export function validateThemeInput(raw: unknown):
  | { ok: true; data: ValidatedThemeData }
  | { ok: false; message: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, message: 'Invalid theme payload.' };
  }
  const body = raw as Record<string, unknown>;
  const name = cleanText(body.name, 100);
  if (name.length < 1) {
    return { ok: false, message: 'Theme name is required.' };
  }

  return {
    ok: true,
    data: {
      name,
      isDefault: body.isDefault === true,
      mainStyle: validateThemeOutputStyle(body.mainStyle, DEFAULT_MAIN_THEME_STYLE),
      stageStyle: validateThemeOutputStyle(body.stageStyle, DEFAULT_STAGE_THEME_STYLE),
    },
  };
}
