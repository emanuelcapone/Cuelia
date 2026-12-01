import { randomUUID } from 'node:crypto';
import {
  DEFAULT_SLIDE_LAYOUT,
  isSongSectionType,
  type SlideLayoutConfig,
  type SongImportFormat,
  type SongInput,
  type SongSection,
  type SongSectionType,
} from '../../../../../packages/contracts/src/index.js';

export interface ValidatedSongData {
  title: string;
  author: string;
  language: string;
  musicalKey: string;
  copyright: string;
  ccliNumber: string;
  notes: string;
  tags: string[];
  sections: SongSection[];
  defaultOrder: string[];
  themeId: string | null;
  backgroundVideoId: string | null;
  backgroundVideoUrl: string | null;
  layout: SlideLayoutConfig;
  searchText: string;
}

const MAX_IMPORT_BYTES = 200_000;
const MAX_IMPORT_SONGS = 100;
const MAX_SECTIONS = 60;
const MAX_TAGS = 25;

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSongSearchText(data: {
  title: string;
  author: string;
  tags: string[];
  sections: SongSection[];
}): string {
  const parts = [
    data.title,
    data.author,
    ...data.tags,
    ...data.sections.map((s) => `${s.label} ${s.lyrics} ${s.translationLyrics ?? ''}`),
  ];
  return normalizeSearchText(parts.join(' '));
}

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

function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = cleanText(item, 40);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(cleaned);
    if (tags.length >= MAX_TAGS) break;
  }
  return tags;
}

export function validateSongInput(raw: unknown):
  | { ok: true; data: ValidatedSongData }
  | { ok: false; message: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, message: 'Invalid song payload.' };
  }
  const body = raw as Record<string, unknown>;
  const title = cleanText(body.title, 160);
  if (title.length < 1) {
    return { ok: false, message: 'Song title is required.' };
  }

  const author = cleanText(body.author, 160);
  const languageRaw = cleanText(body.language, 16).toLowerCase();
  const language = languageRaw.length >= 2 ? languageRaw : 'it';
  const musicalKey = cleanText(body.musicalKey, 24);
  const copyright = cleanText(body.copyright, 240);
  const ccliNumber = cleanText(body.ccliNumber, 40);
  const notes = cleanMultilineText(body.notes, 2000);
  const tags = normalizeTags(body.tags);

  if (!Array.isArray(body.sections) || body.sections.length === 0) {
    return { ok: false, message: 'At least one song section is required.' };
  }
  if (body.sections.length > MAX_SECTIONS) {
    return { ok: false, message: `Too many sections (max ${MAX_SECTIONS}).` };
  }

  const usedIds = new Set<string>();
  const sections: SongSection[] = [];
  for (let i = 0; i < body.sections.length; i += 1) {
    const entry = body.sections[i];
    if (!entry || typeof entry !== 'object') {
      return { ok: false, message: `Invalid section at index ${i}.` };
    }
    const sec = entry as Record<string, unknown>;
    const type: SongSectionType = isSongSectionType(sec.type) ? sec.type : 'verse';
    const lyrics = cleanMultilineText(sec.lyrics, 8000);
    if (!lyrics) {
      return { ok: false, message: `Section ${i + 1} must contain lyrics.` };
    }
    const translationLyrics = cleanMultilineText(sec.translationLyrics, 8000);
    const rawId = cleanText(sec.id, 48).replace(/[^a-zA-Z0-9_-]/g, '');
    const id = rawId && !usedIds.has(rawId) ? rawId : `sec_${randomUUID().slice(0, 8)}`;
    usedIds.add(id);
    const label = cleanText(sec.label, 60) || defaultSectionLabel(type, i + 1);
    sections.push({
      id,
      type,
      label,
      lyrics,
      ...(translationLyrics ? { translationLyrics } : {}),
    });
  }

  const validIds = new Set(sections.map((s) => s.id));
  let defaultOrder: string[] = [];
  if (Array.isArray(body.defaultOrder)) {
    defaultOrder = body.defaultOrder
      .filter((item): item is string => typeof item === 'string' && validIds.has(item))
      .slice(0, 120);
  }
  if (defaultOrder.length === 0) {
    defaultOrder = sections.map((s) => s.id);
  }

  const searchText = buildSongSearchText({ title, author, tags, sections });
  const themeId =
    typeof body.themeId === 'string' && body.themeId.trim().length > 0
      ? cleanText(body.themeId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || null
      : null;
  const backgroundVideoId =
    typeof body.backgroundVideoId === 'string' && body.backgroundVideoId.trim().length > 0
      ? cleanText(body.backgroundVideoId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || null
      : null;
  let backgroundVideoUrl: string | null = null;
  if (typeof body.backgroundVideoUrl === 'string') {
    const trimmedUrl = body.backgroundVideoUrl.trim();
    if (trimmedUrl.startsWith('/api/v1/media/')) {
      try {
        const parsedUrl = new URL(trimmedUrl, 'http://localhost');
        if (
          parsedUrl.origin === 'http://localhost' &&
          /^\/api\/v1\/media\/[^/]+\/file$/.test(parsedUrl.pathname) &&
          parsedUrl.searchParams.get('workspaceId')
        ) {
          backgroundVideoUrl = `${parsedUrl.pathname}${parsedUrl.search}`;
        }
      } catch {
        backgroundVideoUrl = null;
      }
    }
  }
  const rawLayout =
    body.layout && typeof body.layout === 'object' ? (body.layout as Record<string, unknown>) : {};
  const layout: SlideLayoutConfig = {
    maxLinesPerSlide:
      typeof rawLayout.maxLinesPerSlide === 'number' && Number.isFinite(rawLayout.maxLinesPerSlide)
        ? Math.max(1, Math.min(12, Math.floor(rawLayout.maxLinesPerSlide)))
        : DEFAULT_SLIDE_LAYOUT.maxLinesPerSlide,
    splitOnBlankLine:
      typeof rawLayout.splitOnBlankLine === 'boolean'
        ? rawLayout.splitOnBlankLine
        : DEFAULT_SLIDE_LAYOUT.splitOnBlankLine,
    showSectionLabel:
      typeof rawLayout.showSectionLabel === 'boolean'
        ? rawLayout.showSectionLabel
        : DEFAULT_SLIDE_LAYOUT.showSectionLabel,
    textAlign:
      rawLayout.textAlign === 'left' ||
      rawLayout.textAlign === 'center' ||
      rawLayout.textAlign === 'right'
        ? rawLayout.textAlign
        : DEFAULT_SLIDE_LAYOUT.textAlign,
    fontSize:
      rawLayout.fontSize === 'sm' ||
      rawLayout.fontSize === 'md' ||
      rawLayout.fontSize === 'lg' ||
      rawLayout.fontSize === 'xl'
        ? rawLayout.fontSize
        : DEFAULT_SLIDE_LAYOUT.fontSize,
    uppercase:
      typeof rawLayout.uppercase === 'boolean'
        ? rawLayout.uppercase
        : DEFAULT_SLIDE_LAYOUT.uppercase,
  };

  return {
    ok: true,
    data: {
      title,
      author,
      language,
      musicalKey,
      copyright,
      ccliNumber,
      notes,
      tags,
      sections,
      defaultOrder,
      themeId,
      backgroundVideoId,
      backgroundVideoUrl,
      layout,
      searchText,
    },
  };
}

function defaultSectionLabel(type: SongSectionType, index: number): string {
  switch (type) {
    case 'chorus':
      return 'Ritornello';
    case 'pre_chorus':
      return 'Pre-Chorus';
    case 'bridge':
      return 'Bridge';
    case 'intro':
      return 'Intro';
    case 'outro':
      return 'Outro';
    case 'tag':
      return 'Tag';
    default:
      return `Strofa ${index}`;
  }
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&amp;/g, '&');
}

function mapCodeToSectionType(codeOrLabel: string): SongSectionType {
  const lower = codeOrLabel.trim().toLowerCase();
  if (
    lower.includes('pre-chorus') ||
    lower.includes('prechorus') ||
    lower.includes('pre ritornello') ||
    /^p\d*[a-z]?$/.test(lower)
  ) {
    return 'pre_chorus';
  }
  if (lower.includes('bridge') || lower.includes('ponte') || /^b\d*[a-z]?$/.test(lower)) {
    return 'bridge';
  }
  if (lower.includes('tag') || lower.includes('coda') || /^t\d*[a-z]?$/.test(lower)) {
    return 'tag';
  }
  if (
    lower.includes('chorus') ||
    lower.includes('ritornello') ||
    lower.includes('coro') ||
    /^c\d*[a-z]?$/.test(lower)
  ) {
    return 'chorus';
  }
  if (lower.includes('intro') || /^i\d*[a-z]?$/.test(lower)) {
    return 'intro';
  }
  if (
    lower.includes('outro') ||
    lower.includes('finale') ||
    lower.includes('ending') ||
    /^e\d*[a-z]?$/.test(lower)
  ) {
    return 'outro';
  }
  return 'verse';
}

function parseOpenLyricsXml(content: string): SongInput[] {
  // Reject DOCTYPE/ENTITY declarations to guarantee zero entity expansion issues.
  const sanitized = content.replace(/<!DOCTYPE[\s\S]*?>/gi, '').replace(/<!ENTITY[\s\S]*?>/gi, '');
  const songBlocks = sanitized.match(/<song\b[\s\S]*?<\/song>/gi);
  const chunks = songBlocks && songBlocks.length > 0 ? songBlocks : [sanitized];

  const results: SongInput[] = [];

  for (const chunk of chunks) {
    const titleMatch = chunk.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? cleanText(decodeXmlEntities(titleMatch[1]!.replace(/<[^>]+>/g, '')), 160) : '';
    if (!title) continue;

    const authorMatches = [...chunk.matchAll(/<author\b[^>]*>([\s\S]*?)<\/author>/gi)];
    const author = cleanText(
      authorMatches
        .map((m) => decodeXmlEntities(m[1]!.replace(/<[^>]+>/g, '')).trim())
        .filter(Boolean)
        .join(', '),
      160,
    );

    const langMatch = chunk.match(/<title\b[^>]*\blang=["']([^"']+)["']/i) ??
      chunk.match(/<song\b[^>]*\bxml:lang=["']([^"']+)["']/i);
    const language = langMatch ? cleanText(langMatch[1], 16).toLowerCase() : 'it';

    const keyMatch = chunk.match(/<key\b[^>]*>([\s\S]*?)<\/key>/i);
    const musicalKey = keyMatch ? cleanText(decodeXmlEntities(keyMatch[1]!), 24) : '';

    const ccliMatch = chunk.match(/<ccliNo\b[^>]*>([\s\S]*?)<\/ccliNo>/i);
    const ccliNumber = ccliMatch ? cleanText(decodeXmlEntities(ccliMatch[1]!), 40) : '';

    const copyrightMatch = chunk.match(/<copyright\b[^>]*>([\s\S]*?)<\/copyright>/i);
    const copyright = copyrightMatch ? cleanText(decodeXmlEntities(copyrightMatch[1]!), 240) : '';

    const themeMatches = [...chunk.matchAll(/<theme\b[^>]*>([\s\S]*?)<\/theme>/gi)];
    const tags = normalizeTags(
      themeMatches.map((m) => decodeXmlEntities(m[1]!.replace(/<[^>]+>/g, ''))),
    );

    const verseMatches = [
      ...chunk.matchAll(/<verse\b([^>]*)>([\s\S]*?)<\/verse>/gi),
    ];

    const sections: SongSection[] = [];
    const nameToId = new Map<string, string>();

    for (let i = 0; i < verseMatches.length; i += 1) {
      const attrs = verseMatches[i]![1] ?? '';
      const inner = verseMatches[i]![2] ?? '';
      const nameAttr = attrs.match(/\bname=["']([^"']+)["']/i)?.[1] ?? `v${i + 1}`;

      const linesMatches = [...inner.matchAll(/<lines\b[^>]*>([\s\S]*?)<\/lines>/gi)];
      const rawBlocks = linesMatches.length > 0 ? linesMatches.map((m) => m[1]!) : [inner];
      const lyrics = cleanMultilineText(
        rawBlocks
          .map((block) =>
            decodeXmlEntities(
              block
                .replace(/<br\s*\/?>/gi, '\n')
                .replace(/<chord\b[^>]*\/>/gi, '')
                .replace(/<[^>]+>/g, ''),
            ),
          )
          .join('\n\n'),
        8000,
      );

      if (!lyrics) continue;
      const type = mapCodeToSectionType(nameAttr);
      const id = `sec_${nameAttr.toLowerCase().replace(/[^a-z0-9_-]/g, '') || i + 1}`;
      const label = nameAttr.toUpperCase();
      sections.push({ id, type, label, lyrics });
      nameToId.set(nameAttr.toLowerCase(), id);
    }

    if (sections.length === 0) continue;

    const orderMatch = chunk.match(/<verseOrder\b[^>]*>([\s\S]*?)<\/verseOrder>/i);
    const defaultOrder: string[] = [];
    if (orderMatch) {
      const tokens = decodeXmlEntities(orderMatch[1]!)
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      for (const token of tokens) {
        const mapped = nameToId.get(token.toLowerCase());
        if (mapped) defaultOrder.push(mapped);
      }
    }

    results.push({
      title,
      author,
      language,
      musicalKey,
      copyright,
      ccliNumber,
      tags,
      sections,
      defaultOrder: defaultOrder.length > 0 ? defaultOrder : sections.map((s) => s.id),
    });
  }

  return results;
}

function stripInlineChords(line: string): string {
  // Remove ChordPro inline chords such as [G], [Am7], [C/E], [F#m] while preserving lyrics.
  return line.replace(/\[[A-G][#b]?(?:m|maj|min|dim|aug|sus|add)?\d*(?:\/[A-G][#b]?)?\]/g, '');
}

export function deriveSongTitleFromFilename(filename: string): string {
  const base = filename
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleanText(base ?? '', 160);
}

function parseChordProOrText(content: string, defaultTitle?: string): SongInput[] {
  const lines = content.replace(/\r\n?/g, '\n').split('\n');

  let title = '';
  let author = '';
  let language = 'it';
  let musicalKey = '';
  let copyright = '';
  let ccliNumber = '';
  const tags: string[] = [];

  const sections: SongSection[] = [];
  let currentType: SongSectionType = 'verse';
  let currentLabel = '';
  let currentLines: string[] = [];
  let sectionCounter = 0;

  function flushSection() {
    const lyrics = cleanMultilineText(currentLines.join('\n'), 8000);
    currentLines = [];
    if (!lyrics) return;
    sectionCounter += 1;
    const label = currentLabel || defaultSectionLabel(currentType, sectionCounter);
    sections.push({
      id: `sec_${sectionCounter}`,
      type: currentType,
      label,
      lyrics,
    });
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    // ChordPro directives: {title: ...}, {artist: ...}, {soc}, {eoc}, etc.
    const directive = trimmed.match(/^\{([a-zA-Z_-]+)(?::\s*(.*))?\}$/);
    if (directive) {
      const cmd = directive[1]!.toLowerCase();
      const val = (directive[2] ?? '').trim();
      if (cmd === 'title' || cmd === 't') {
        title = cleanText(val, 160);
      } else if (cmd === 'artist' || cmd === 'author' || cmd === 'subtitle' || cmd === 'st') {
        if (!author) author = cleanText(val, 160);
      } else if (cmd === 'key') {
        musicalKey = cleanText(val, 24);
      } else if (cmd === 'copyright') {
        copyright = cleanText(val, 240);
      } else if (cmd === 'ccli') {
        ccliNumber = cleanText(val, 40);
      } else if (cmd === 'language' || cmd === 'lang') {
        language = cleanText(val, 16).toLowerCase() || 'it';
      } else if (cmd === 'tag' || cmd === 'tags') {
        for (const piece of val.split(',')) {
          const clean = cleanText(piece, 40);
          if (clean) tags.push(clean);
        }
      } else if (cmd === 'start_of_chorus' || cmd === 'soc') {
        flushSection();
        currentType = 'chorus';
        currentLabel = cleanText(val, 60) || 'Ritornello';
      } else if (cmd === 'start_of_bridge' || cmd === 'sob') {
        flushSection();
        currentType = 'bridge';
        currentLabel = cleanText(val, 60) || 'Bridge';
      } else if (cmd === 'start_of_verse' || cmd === 'sov') {
        flushSection();
        currentType = 'verse';
        currentLabel = cleanText(val, 60) || '';
      } else if (
        cmd === 'end_of_chorus' ||
        cmd === 'eoc' ||
        cmd === 'end_of_bridge' ||
        cmd === 'eob' ||
        cmd === 'end_of_verse' ||
        cmd === 'eov'
      ) {
        flushSection();
        currentType = 'verse';
        currentLabel = '';
      }
      continue;
    }

    // Section heading line like [Strofa 1], [Ritornello], [Chorus], [Bridge], [Pre-Chorus], [Outro]
    const heading = trimmed.match(/^\[([^\]]{2,40})\]$/);
    if (heading && !/^[A-G][#b]?(?:m|maj|min|dim|aug|sus|add)?\d*(?:\/[A-G][#b]?)?$/.test(heading[1]!)) {
      flushSection();
      currentLabel = cleanText(heading[1], 60);
      currentType = mapCodeToSectionType(currentLabel);
      continue;
    }

    // Blank line splits unlabeled verses
    if (trimmed.length === 0) {
      if (currentLines.length > 0 && !currentLabel) {
        flushSection();
        currentType = 'verse';
        currentLabel = '';
      }
      continue;
    }

    const cleanedLyricLine = stripInlineChords(rawLine).trimEnd();
    if (cleanedLyricLine.trim().length > 0) {
      currentLines.push(cleanedLyricLine);
    }
  }

  flushSection();

  if (!title && defaultTitle) {
    title = cleanText(defaultTitle, 160);
  }

  if (!title && sections.length > 0) {
    const firstLine = sections[0]!.lyrics.split('\n')[0] ?? '';
    title = cleanText(firstLine, 80);
  }

  if (!title || sections.length === 0) {
    return [];
  }

  return [
    {
      title,
      author,
      language,
      musicalKey,
      copyright,
      ccliNumber,
      tags: normalizeTags(tags),
      sections,
      defaultOrder: sections.map((s) => s.id),
    },
  ];
}

function parseJsonSongs(content: string): SongInput[] {
  const parsed = JSON.parse(content) as unknown;
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { songs?: unknown }).songs)
      ? ((parsed as { songs: unknown[] }).songs)
      : [parsed];

  const valid: SongInput[] = [];
  for (const item of list.slice(0, MAX_IMPORT_SONGS)) {
    const check = validateSongInput(item);
    if (check.ok) {
      valid.push(check.data);
    }
  }
  return valid;
}

export function parseImportedSongs(
  content: string,
  format: SongImportFormat = 'auto',
  defaultTitle?: string,
): { ok: true; songs: ValidatedSongData[] } | { ok: false; message: string } {
  if (typeof content !== 'string' || content.trim().length === 0) {
    return { ok: false, message: 'Import content is empty.' };
  }
  if (Buffer.byteLength(content, 'utf8') > MAX_IMPORT_BYTES) {
    return { ok: false, message: 'Import payload exceeds maximum allowed size (200 KB).' };
  }

  const trimmed = content.trim();
  let detected: Exclude<SongImportFormat, 'auto'>;
  if (format !== 'auto') {
    detected = format;
  } else if (trimmed.startsWith('<')) {
    detected = 'openlyrics_xml';
  } else if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const candidate = JSON.parse(trimmed) as unknown;
      detected = candidate !== null && typeof candidate === 'object' ? 'json' : 'chordpro';
    } catch {
      detected = 'chordpro';
    }
  } else {
    detected = 'chordpro';
  }

  let parsedInputs: SongInput[];
  try {
    if (detected === 'json') {
      parsedInputs = parseJsonSongs(trimmed);
    } else if (detected === 'openlyrics_xml') {
      parsedInputs = parseOpenLyricsXml(trimmed);
    } else {
      parsedInputs = parseChordProOrText(trimmed, defaultTitle);
    }
  } catch {
    return { ok: false, message: 'Failed to parse import content for the selected format.' };
  }

  const validated: ValidatedSongData[] = [];
  for (const candidate of parsedInputs.slice(0, MAX_IMPORT_SONGS)) {
    const check = validateSongInput(candidate);
    if (check.ok) {
      validated.push(check.data);
    }
  }

  if (validated.length === 0) {
    return {
      ok: false,
      message: 'No valid songs found. Check title and lyrics formatting and try again.',
    };
  }

  return { ok: true, songs: validated };
}
