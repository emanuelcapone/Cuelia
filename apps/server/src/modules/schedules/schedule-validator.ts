import { randomUUID } from 'node:crypto';
import {
  DEFAULT_SLIDE_LAYOUT,
  isScheduleItemKind,
  isSongSectionType,
  type ScheduleItem,
  type ScheduleSongSnapshot,
  type SlideFontSize,
  type SlideLayoutConfig,
  type SlideTextAlign,
  type SongSection,
} from '../../../../../packages/contracts/src/index.js';

export interface ValidatedScheduleData {
  title: string;
  serviceDate: string;
  notes: string;
  items: ScheduleItem[];
}

const MAX_SCHEDULE_ITEMS = 150;
const MAX_SECTIONS_PER_ITEM = 60;
const VALID_ALIGN: readonly SlideTextAlign[] = ['left', 'center', 'right'];
const VALID_FONT_SIZES: readonly SlideFontSize[] = ['sm', 'md', 'lg', 'xl'];

function stripControlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code === 9 || code === 10 || (code >= 32 && code !== 127)) {
      out += value[i];
    }
  }
  return out;
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return stripControlChars(value.replace(/\r\n?/g, '\n')).trim().slice(0, maxLength);
}

function cleanMultilineText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return stripControlChars(value.replace(/\r\n?/g, '\n'))
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim()
    .slice(0, maxLength);
}

function validateLayout(raw: unknown): SlideLayoutConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SLIDE_LAYOUT };
  }
  const obj = raw as Record<string, unknown>;
  const rawMaxLines =
    typeof obj.maxLinesPerSlide === 'number' && Number.isFinite(obj.maxLinesPerSlide)
      ? Math.max(1, Math.min(12, Math.floor(obj.maxLinesPerSlide)))
      : DEFAULT_SLIDE_LAYOUT.maxLinesPerSlide;

  const textAlign: SlideTextAlign =
    typeof obj.textAlign === 'string' && VALID_ALIGN.includes(obj.textAlign as SlideTextAlign)
      ? (obj.textAlign as SlideTextAlign)
      : DEFAULT_SLIDE_LAYOUT.textAlign;

  const fontSize: SlideFontSize =
    typeof obj.fontSize === 'string' && VALID_FONT_SIZES.includes(obj.fontSize as SlideFontSize)
      ? (obj.fontSize as SlideFontSize)
      : DEFAULT_SLIDE_LAYOUT.fontSize;

  return {
    maxLinesPerSlide: rawMaxLines,
    splitOnBlankLine:
      typeof obj.splitOnBlankLine === 'boolean'
        ? obj.splitOnBlankLine
        : DEFAULT_SLIDE_LAYOUT.splitOnBlankLine,
    showSectionLabel:
      typeof obj.showSectionLabel === 'boolean'
        ? obj.showSectionLabel
        : DEFAULT_SLIDE_LAYOUT.showSectionLabel,
    textAlign,
    fontSize,
    uppercase:
      typeof obj.uppercase === 'boolean' ? obj.uppercase : DEFAULT_SLIDE_LAYOUT.uppercase,
  };
}

function validateSongSnapshot(raw: unknown): ScheduleSongSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawSections = Array.isArray(obj.sections) ? obj.sections : [];
  const usedIds = new Set<string>();
  const sections: SongSection[] = [];

  for (let i = 0; i < Math.min(rawSections.length, MAX_SECTIONS_PER_ITEM); i += 1) {
    const entry = rawSections[i];
    if (!entry || typeof entry !== 'object') continue;
    const sec = entry as Record<string, unknown>;
    const type = isSongSectionType(sec.type) ? sec.type : 'verse';
    const lyrics = cleanMultilineText(sec.lyrics, 8000);
    if (!lyrics) continue;
    const translationLyrics = cleanMultilineText(sec.translationLyrics, 8000);
    const rawId = cleanText(sec.id, 48).replace(/[^a-zA-Z0-9_-]/g, '');
    const id = rawId && !usedIds.has(rawId) ? rawId : `sec_${randomUUID().slice(0, 8)}`;
    usedIds.add(id);
    const label = cleanText(sec.label, 60) || `Sezione ${i + 1}`;
    sections.push({
      id,
      type,
      label,
      lyrics,
      ...(translationLyrics ? { translationLyrics } : {}),
    });
  }

  const validIds = new Set(sections.map((s) => s.id));
  const rawOrder = Array.isArray(obj.order) ? obj.order : [];
  let order = rawOrder
    .filter((id): id is string => typeof id === 'string' && validIds.has(id))
    .slice(0, 120);
  if (order.length === 0) {
    order = sections.map((s) => s.id);
  }

  return {
    author: cleanText(obj.author, 160),
    language: cleanText(obj.language, 16).toLowerCase() || 'it',
    musicalKey: cleanText(obj.musicalKey, 24),
    sections,
    order,
  };
}

export function validateScheduleInput(raw: unknown):
  | { ok: true; data: ValidatedScheduleData }
  | { ok: false; message: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, message: 'Invalid schedule payload.' };
  }
  const body = raw as Record<string, unknown>;
  const title = cleanText(body.title, 160);
  if (title.length < 1) {
    return { ok: false, message: 'Schedule title is required.' };
  }

  const rawDate = cleanText(body.serviceDate, 20);
  const serviceDate = rawDate === '' || /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';
  const notes = cleanMultilineText(body.notes, 2000);

  if (body.items !== undefined && !Array.isArray(body.items)) {
    return { ok: false, message: 'Schedule items must be an array.' };
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length > MAX_SCHEDULE_ITEMS) {
    return { ok: false, message: `Too many schedule items (max ${MAX_SCHEDULE_ITEMS}).` };
  }

  const usedItemIds = new Set<string>();
  const items: ScheduleItem[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const entry = rawItems[i];
    if (!entry || typeof entry !== 'object') {
      return { ok: false, message: `Invalid schedule item at index ${i}.` };
    }
    const item = entry as Record<string, unknown>;
    const kind = isScheduleItemKind(item.kind) ? item.kind : 'custom_text';
    const itemTitle = cleanText(item.title, 160);
    if (!itemTitle) {
      return { ok: false, message: `Schedule item ${i + 1} requires a title.` };
    }

    const rawId = cleanText(item.id, 64).replace(/[^a-zA-Z0-9_-]/g, '');
    const id = rawId && !usedItemIds.has(rawId) ? rawId : `item_${randomUUID().slice(0, 8)}`;
    usedItemIds.add(id);

    const songId =
      typeof item.songId === 'string' && item.songId.trim().length > 0
        ? cleanText(item.songId, 64)
        : null;
    const songSnapshot = kind === 'song' ? validateSongSnapshot(item.songSnapshot) : null;
    const customBody = kind === 'song' ? '' : cleanMultilineText(item.customBody, 16000);
    const customSecondaryBody =
      kind === 'song' ? '' : cleanMultilineText(item.customSecondaryBody, 16000);
    const themeId =
      typeof item.themeId === 'string' && item.themeId.trim().length > 0
        ? cleanText(item.themeId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || null
        : null;
    const isMediaItem = kind === 'image' || kind === 'video' || kind === 'presentation';
    const mediaId =
      isMediaItem && typeof item.mediaId === 'string' && item.mediaId.trim().length > 0
        ? cleanText(item.mediaId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || null
        : null;
    const rawMediaUrl = typeof item.mediaUrl === 'string' ? item.mediaUrl.trim() : '';
    const safeMediaUrl =
      isMediaItem &&
      /^\/api\/v1\/media\/[a-zA-Z0-9_-]+\/file\?workspaceId=[a-zA-Z0-9_-]+$/.test(rawMediaUrl)
        ? rawMediaUrl
        : null;
    const imageFit =
      (kind === 'image' || kind === 'video') &&
      (item.imageFit === 'contain' || item.imageFit === 'cover' || item.imageFit === 'fill')
        ? item.imageFit
        : kind === 'image' || kind === 'video'
          ? 'contain'
          : undefined;
    const pageCount =
      kind === 'presentation'
        ? Math.max(
            1,
            Math.min(
              200,
              Math.floor(
                typeof item.pageCount === 'number' && Number.isFinite(item.pageCount)
                  ? item.pageCount
                  : 1,
              ),
            ),
          )
        : undefined;

    const rawBgVideoId =
      typeof item.backgroundVideoId === 'string' && item.backgroundVideoId.trim().length > 0
        ? cleanText(item.backgroundVideoId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || null
        : null;
    const rawBgVideoUrl =
      typeof item.backgroundVideoUrl === 'string' ? item.backgroundVideoUrl.trim() : '';
    const safeBgVideoUrl =
      rawBgVideoId &&
      /^\/api\/v1\/media\/[a-zA-Z0-9_-]+\/file\?workspaceId=[a-zA-Z0-9_-]+$/.test(rawBgVideoUrl)
        ? rawBgVideoUrl
        : null;

    items.push({
      id,
      kind,
      title: itemTitle,
      subtitle: cleanText(item.subtitle, 160),
      notes: cleanMultilineText(item.notes, 1000),
      songId,
      songSnapshot,
      customBody,
      ...(customSecondaryBody ? { customSecondaryBody } : {}),
      layout: validateLayout(item.layout),
      themeId,
      mediaId,
      mediaUrl: safeMediaUrl,
      ...(imageFit ? { imageFit } : {}),
      ...(pageCount !== undefined ? { pageCount } : {}),
      backgroundVideoId: rawBgVideoId,
      backgroundVideoUrl: safeBgVideoUrl,
    });
  }

  return {
    ok: true,
    data: {
      title,
      serviceDate,
      notes,
      items,
    },
  };
}
