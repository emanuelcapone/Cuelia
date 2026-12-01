import type { BibleImportFormat } from '../../../../../packages/contracts/src/index.js';
import type { StoredBibleBook } from '../../db/schema.js';

export interface ParsedBibleImport {
  code: string;
  name: string;
  language: string;
  books: StoredBibleBook[];
}

export const MAX_BIBLE_IMPORT_CHARS = 25_000_000;

export function normalizeLookupText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function stripUnsafeXmlDeclarations(xml: string): string {
  return xml
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

function readXmlAttr(tagAttrs: string, attrName: string): string {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = re.exec(tagAttrs);
  return decodeXmlEntities((match?.[1] ?? match?.[2] ?? '').trim());
}

function parseJsonBible(content: string): ParsedBibleImport {
  const parsedRaw = JSON.parse(content) as unknown;
  const isArrayRoot = Array.isArray(parsedRaw);
  const parsed = (!isArrayRoot && parsedRaw && typeof parsedRaw === 'object'
    ? parsedRaw
    : {}) as Record<string, unknown>;
  if (!isArrayRoot && (!parsedRaw || typeof parsedRaw !== 'object')) {
    throw new Error('INVALID_BIBLE_JSON');
  }

  const code = String(parsed.code ?? 'CUSTOM').trim().toUpperCase().slice(0, 16) || 'CUSTOM';
  const name = String(parsed.name ?? code).trim().slice(0, 120) || code;
  const language = String(parsed.language ?? 'it').trim().toLowerCase().slice(0, 16) || 'it';
  const rawBooks = isArrayRoot
    ? parsedRaw
    : Array.isArray(parsed.books)
      ? parsed.books
      : [];

  const usedBookIds = new Set<string>();
  const books: StoredBibleBook[] = [];
  for (let i = 0; i < Math.min(rawBooks.length, 100); i += 1) {
    const rawBook = rawBooks[i];
    if (!rawBook || typeof rawBook !== 'object') continue;
    const obj = rawBook as Record<string, unknown>;
    const bookName = String(
      obj.name ?? obj.title ?? obj.book ?? obj.bookName ?? obj.abbrev ?? '',
    )
      .trim()
      .slice(0, 80);
    if (!bookName) continue;
    const baseBookId =
      String(obj.id ?? obj.abbrev ?? bookName.slice(0, 3))
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 16) || `BK${i + 1}`;
    let bookId = baseBookId;
    if (usedBookIds.has(bookId)) {
      bookId = `${baseBookId.slice(0, 11)}_${i + 1}`;
    }
    usedBookIds.add(bookId);
    const aliases = Array.isArray(obj.aliases)
      ? obj.aliases
          .filter((a): a is string => typeof a === 'string')
          .map((a) => a.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 12)
      : typeof obj.abbrev === 'string' && obj.abbrev.trim()
        ? [obj.abbrev.trim().toLowerCase()]
        : [];

    const chapters: Record<string, Record<string, string>> = {};
    if (Array.isArray(obj.chapters)) {
      for (let cIdx = 0; cIdx < obj.chapters.length; cIdx += 1) {
        const chapArr = obj.chapters[cIdx];
        if (!Array.isArray(chapArr)) continue;
        const verses: Record<string, string> = {};
        for (let vIdx = 0; vIdx < chapArr.length; vIdx += 1) {
          const vText = typeof chapArr[vIdx] === 'string' ? chapArr[vIdx].trim().slice(0, 2000) : '';
          if (vText) verses[String(vIdx + 1)] = vText;
        }
        if (Object.keys(verses).length > 0) {
          chapters[String(cIdx + 1)] = verses;
        }
      }
    } else if (obj.chapters && typeof obj.chapters === 'object') {
      for (const [chapKey, chapVal] of Object.entries(obj.chapters as Record<string, unknown>)) {
        const chapNum = String(Number.parseInt(chapKey, 10));
        if (!Number.isFinite(Number(chapNum)) || Number(chapNum) < 1) continue;
        if (!chapVal || typeof chapVal !== 'object') continue;
        const verses: Record<string, string> = {};
        for (const [vKey, vVal] of Object.entries(chapVal as Record<string, unknown>)) {
          const vNum = String(Number.parseInt(vKey, 10));
          if (!Number.isFinite(Number(vNum)) || Number(vNum) < 1) continue;
          const vText = typeof vVal === 'string' ? vVal.trim().slice(0, 2000) : '';
          if (vText) verses[vNum] = vText;
        }
        if (Object.keys(verses).length > 0) {
          chapters[chapNum] = verses;
        }
      }
    }

    if (Object.keys(chapters).length > 0) {
      books.push({ id: bookId, name: bookName, aliases, chapters });
    }
  }

  if (books.length === 0) {
    throw new Error('EMPTY_BIBLE_IMPORT');
  }
  return { code, name, language, books };
}

function parseZefaniaXml(rawXml: string, fallbackMeta?: { code?: string; name?: string; language?: string }): ParsedBibleImport {
  const xml = stripUnsafeXmlDeclarations(rawXml);
  const rootMatch = /<XMLBIBLE\b([^>]*)>/i.exec(xml);
  const rootAttrs = rootMatch?.[1] ?? '';
  const name =
    (fallbackMeta?.name?.trim() || readXmlAttr(rootAttrs, 'biblename') || 'Bibbia importata').slice(
      0,
      120,
    );
  const code =
    (fallbackMeta?.code?.trim() || readXmlAttr(rootAttrs, 'identifier') || name.slice(0, 6))
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 16) || 'XML';
  const language = (fallbackMeta?.language?.trim() || 'it').toLowerCase().slice(0, 16);

  const usedZefIds = new Set<string>();
  const books: StoredBibleBook[] = [];
  const bookRe = /<BIBLEBOOK\b([^>]*)>([\s\S]*?)<\/BIBLEBOOK>/gi;
  let bookMatch: RegExpExecArray | null;
  let bookIdx = 0;

  while ((bookMatch = bookRe.exec(xml)) !== null) {
    bookIdx += 1;
    const attrs = bookMatch[1] ?? '';
    const body = bookMatch[2] ?? '';
    const bookName = (readXmlAttr(attrs, 'bname') || `Libro ${bookIdx}`).slice(0, 80);
    const shortAlias = readXmlAttr(attrs, 'bsname').toLowerCase();
    const bookNum = readXmlAttr(attrs, 'bnumber') || String(bookIdx);
    const baseZefId = `B${bookNum}`.replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || `B${bookIdx}`;
    const bookId = usedZefIds.has(baseZefId) ? `${baseZefId.slice(0, 11)}_${bookIdx}` : baseZefId;
    usedZefIds.add(bookId);

    const chapters: Record<string, Record<string, string>> = {};
    const chapRe = /<CHAPTER\b([^>]*)>([\s\S]*?)<\/CHAPTER>/gi;
    let chapMatch: RegExpExecArray | null;

    while ((chapMatch = chapRe.exec(body)) !== null) {
      const chapNum = String(Number.parseInt(readXmlAttr(chapMatch[1] ?? '', 'cnumber'), 10));
      if (!Number.isFinite(Number(chapNum)) || Number(chapNum) < 1) continue;
      const chapBody = chapMatch[2] ?? '';
      const verses: Record<string, string> = {};
      const versRe = /<VERS\b([^>]*)>([\s\S]*?)<\/VERS>/gi;
      let versMatch: RegExpExecArray | null;

      while ((versMatch = versRe.exec(chapBody)) !== null) {
        const vNum = String(Number.parseInt(readXmlAttr(versMatch[1] ?? '', 'vnumber'), 10));
        if (!Number.isFinite(Number(vNum)) || Number(vNum) < 1) continue;
        const text = decodeXmlEntities((versMatch[2] ?? '').replace(/<[^>]+>/g, ' '))
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 2000);
        if (text) verses[vNum] = text;
      }

      if (Object.keys(verses).length > 0) {
        chapters[chapNum] = verses;
      }
    }

    if (Object.keys(chapters).length > 0) {
      books.push({
        id: bookId,
        name: bookName,
        aliases: shortAlias ? [shortAlias] : [],
        chapters,
      });
    }
  }

  if (books.length === 0) {
    throw new Error('EMPTY_BIBLE_IMPORT');
  }
  return { code, name, language, books };
}

function parseOsisXml(rawXml: string, fallbackMeta?: { code?: string; name?: string; language?: string }): ParsedBibleImport {
  const xml = stripUnsafeXmlDeclarations(rawXml);
  const booksById = new Map<string, StoredBibleBook>();

  const addOsisVerse = (osisId: string, rawBody: string) => {
    const parts = osisId.split('.');
    if (parts.length < 3) return;
    const rawBook = parts[0]!.trim();
    const chapNum = String(Number.parseInt(parts[1]!, 10));
    const verseNum = String(Number.parseInt(parts[2]!, 10));
    if (!rawBook || !Number.isFinite(Number(chapNum)) || !Number.isFinite(Number(verseNum))) {
      return;
    }

    const text = decodeXmlEntities(rawBody.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 2000);
    if (!text) return;

    const bookId = rawBook.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
    let book = booksById.get(bookId);
    if (!book) {
      book = { id: bookId, name: rawBook, aliases: [rawBook.toLowerCase()], chapters: {} };
      booksById.set(bookId, book);
    }
    if (!book.chapters[chapNum]) book.chapters[chapNum] = {};
    book.chapters[chapNum]![verseNum] = text;
  };

  const verseRe = /<verse\b([^>]*)>([\s\S]*?)<\/verse>/gi;
  let match: RegExpExecArray | null;
  while ((match = verseRe.exec(xml)) !== null) {
    addOsisVerse(readXmlAttr(match[1] ?? '', 'osisID'), match[2] ?? '');
  }

  const milestoneRe = /<verse\b([^>]*)\bosisID\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*\/>([\s\S]*?)(?=<verse\b[^>]*\beID=|<\/chapter>|<\/div>|$)/gi;
  while ((match = milestoneRe.exec(xml)) !== null) {
    const osisId = decodeXmlEntities((match[2] ?? match[3] ?? '').trim());
    if (osisId) {
      addOsisVerse(osisId, match[4] ?? '');
    }
  }

  const books = [...booksById.values()];
  if (books.length === 0) {
    throw new Error('EMPTY_BIBLE_IMPORT');
  }

  const name = (fallbackMeta?.name?.trim() || 'OSIS Bible').slice(0, 120);
  const code =
    (fallbackMeta?.code?.trim() || 'OSIS')
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 16) || 'OSIS';
  const language = (fallbackMeta?.language?.trim() || 'it').toLowerCase().slice(0, 16);
  return { code, name, language, books };
}

export function parseBibleImport(input: {
  format: BibleImportFormat;
  content: string;
  code?: string;
  name?: string;
  language?: string;
}): ParsedBibleImport {
  const trimmed = input.content.trim();
  if (!trimmed || trimmed.length > MAX_BIBLE_IMPORT_CHARS) {
    throw new Error('INVALID_BIBLE_IMPORT_SIZE');
  }

  let effectiveFormat = input.format;
  if (effectiveFormat === 'auto') {
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      effectiveFormat = 'json';
    } else if (/<XMLBIBLE\b/i.test(trimmed) || /<BIBLEBOOK\b/i.test(trimmed)) {
      effectiveFormat = 'zefania_xml';
    } else if (/<osis\b/i.test(trimmed) || /<verse\b[^>]*osisID=/i.test(trimmed)) {
      effectiveFormat = 'osis_xml';
    } else {
      throw new Error('UNSUPPORTED_BIBLE_FORMAT');
    }
  }

  const meta = { code: input.code, name: input.name, language: input.language };
  if (effectiveFormat === 'json') {
    const parsed = parseJsonBible(trimmed);
    return {
      code: (meta.code?.trim().toUpperCase().slice(0, 16) || parsed.code) || 'CUSTOM',
      name: meta.name?.trim().slice(0, 120) || parsed.name,
      language: meta.language?.trim().toLowerCase().slice(0, 16) || parsed.language,
      books: parsed.books,
    };
  }
  if (effectiveFormat === 'zefania_xml') {
    return parseZefaniaXml(trimmed, meta);
  }
  return parseOsisXml(trimmed, meta);
}

export interface ParsedReference {
  bookQuery: string;
  chapter: number;
  startVerse?: number;
  endVerse?: number;
}

/**
 * Parses human Bible references such as:
 * - "Giovanni 3:16-18"
 * - "Gv 3,16"
 * - "1 Corinzi 13:4-8"
 * - "Salmi 23"
 */
export function parseBibleReference(rawRef: string): ParsedReference | null {
  const clean = rawRef.trim().replace(/\s+/g, ' ');
  if (!clean || clean.length > 100) return null;

  const match = /^([1-3]?\s*[\p{L}.]+(?:\s+[\p{L}.]+)*)\s+(\d+)(?:\s*[:,.]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?$/u.exec(
    clean,
  );
  if (!match) return null;

  const bookQuery = match[1]!.trim();
  const chapter = Number.parseInt(match[2]!, 10);
  const startVerse = match[3] ? Number.parseInt(match[3], 10) : undefined;
  const endVerse = match[4] ? Number.parseInt(match[4], 10) : startVerse;

  if (!Number.isFinite(chapter) || chapter < 1) return null;
  if (startVerse !== undefined && (!Number.isFinite(startVerse) || startVerse < 1)) return null;
  if (endVerse !== undefined && (!Number.isFinite(endVerse) || endVerse < (startVerse ?? 1))) {
    return null;
  }

  return { bookQuery, chapter, startVerse, endVerse };
}

const CANONICAL_BOOK_ALIASES: ReadonlyArray<readonly string[]> = [
  ['gen', 'gn', 'ge', 'genesi', 'genesis', 'genese', '1mo', 'b1'],
  ['exod', 'ex', 'es', 'esodo', 'exodus', 'exodo', 'exode', '2mo', 'b2'],
  ['lev', 'lv', 'le', 'levitico', 'leviticus', 'levitique', '3mo', 'b3'],
  ['num', 'nm', 'nu', 'numeri', 'numbers', 'numeros', '4mo', 'b4'],
  ['deut', 'dt', 'de', 'deuteronomio', 'deuteronomy', 'deuteronome', '5mo', 'b5'],
  ['josh', 'jos', 'gs', 'giosue', 'joshua', 'josue', 'b6'],
  ['judg', 'jdg', 'gdc', 'giudici', 'judges', 'jueces', 'juges', 'b7'],
  ['ruth', 'rt', 'ru', 'rut', 'b8'],
  ['1sam', '1sa', '1sm', '1 samuele', '1 samuel', 'b9'],
  ['2sam', '2sa', '2sm', '2 samuele', '2 samuel', 'b10'],
  ['1kgs', '1ki', '1re', '1 re', '1 kings', '1 reyes', '1 rois', 'b11'],
  ['2kgs', '2ki', '2re', '2 re', '2 kings', '2 reyes', '2 rois', 'b12'],
  ['1chr', '1ch', '1cr', '1 cronache', '1 chronicles', '1 cronicas', 'b13'],
  ['2chr', '2ch', '2cr', '2 cronache', '2 chronicles', '2 cronicas', 'b14'],
  ['ezra', 'ezr', 'esd', 'esdra', 'esdras', 'b15'],
  ['neh', 'ne', 'neemia', 'nehemiah', 'nehemias', 'nehemie', 'b16'],
  ['esth', 'est', 'ester', 'esther', 'b17'],
  ['job', 'jb', 'gb', 'giobbe', 'hiob', 'b18'],
  ['ps', 'psa', 'sl', 'sal', 'salmi', 'salmo', 'psalms', 'psalm', 'salmos', 'psaumes', 'b19'],
  ['prov', 'pr', 'prv', 'proverbi', 'proverbs', 'proverbios', 'proverbes', 'b20'],
  ['eccl', 'ec', 'qo', 'ecclesiaste', 'qoelet', 'ecclesiastes', 'b21'],
  ['song', 'sos', 'ct', 'cantico', 'cantico dei cantici', 'song of solomon', 'cantares', 'b22'],
  ['isa', 'is', 'isaia', 'isaiah', 'isaias', 'esaie', 'b23'],
  ['jer', 'jr', 'ger', 'geremia', 'jeremiah', 'jeremias', 'jeremie', 'b24'],
  ['lam', 'lm', 'la', 'lamentazioni', 'lamentations', 'lamentaciones', 'b25'],
  ['ezek', 'ezk', 'ez', 'ezechiele', 'ezekiel', 'ezequiel', 'b26'],
  ['dan', 'dn', 'da', 'daniele', 'daniel', 'b27'],
  ['hos', 'ho', 'os', 'osea', 'hosea', 'oseas', 'osee', 'b28'],
  ['joel', 'jl', 'gioele', 'b29'],
  ['amos', 'am', 'b30'],
  ['obad', 'ob', 'ab', 'abdia', 'obadiah', 'abdias', 'b31'],
  ['jonah', 'jon', 'giona', 'jonas', 'b32'],
  ['mic', 'mi', 'mc', 'michea', 'micah', 'miqueas', 'michee', 'b33'],
  ['nah', 'na', 'naum', 'nahum', 'b34'],
  ['hab', 'hb', 'abacuc', 'habakkuk', 'habacuc', 'b35'],
  ['zeph', 'zep', 'sf', 'sofonia', 'zephaniah', 'sofonias', 'sophonie', 'b36'],
  ['hag', 'hg', 'ag', 'aggeo', 'haggai', 'hageo', 'aggee', 'b37'],
  ['zech', 'zec', 'zc', 'zaccaria', 'zechariah', 'zacarias', 'zacharie', 'b38'],
  ['mal', 'ml', 'malachia', 'malachi', 'malaquias', 'malachie', 'b39'],
  ['matt', 'mt', 'matteo', 'matthew', 'mateo', 'matthieu', 'matthaus', 'b40'],
  ['mark', 'mk', 'mr', 'mc', 'marco', 'marcos', 'marc', 'markus', 'b41'],
  ['luke', 'lk', 'lc', 'lu', 'luca', 'lucas', 'luc', 'lukas', 'b42'],
  [
    'john',
    'jhn',
    'jn',
    'joh',
    'jo',
    'gv',
    'giovanni',
    'juan',
    'jean',
    'johannes',
    'joao',
    'ioan',
    'ioannes',
    'b43',
  ],
  ['acts', 'act', 'ac', 'at', 'atti', 'atti degli apostoli', 'hechos', 'actes', 'b44'],
  ['rom', 'rm', 'ro', 'romani', 'romans', 'romanos', 'romains', 'b45'],
  ['1cor', '1co', '1 corinzi', '1 corinthians', '1 corintios', '1 corinthiens', 'b46'],
  ['2cor', '2co', '2 corinzi', '2 corinthians', '2 corintios', '2 corinthiens', 'b47'],
  ['gal', 'ga', 'galati', 'galatians', 'galatas', 'galates', 'b48'],
  ['eph', 'ep', 'ef', 'efesini', 'ephesians', 'efesios', 'ephesiens', 'b49'],
  ['phil', 'php', 'fl', 'filippesi', 'philippians', 'filipenses', 'philippiens', 'b50'],
  ['col', 'cl', 'colossesi', 'colossians', 'colosenses', 'colossiens', 'b51'],
  ['1thess', '1th', '1ts', '1 tessalonicesi', '1 thessalonians', 'b52'],
  ['2thess', '2th', '2ts', '2 tessalonicesi', '2 thessalonians', 'b53'],
  ['1tim', '1ti', '1tm', '1 timoteo', '1 timothy', 'b54'],
  ['2tim', '2ti', '2tm', '2 timoteo', '2 timothy', 'b55'],
  ['titus', 'tit', 'ti', 'tt', 'tito', 'tite', 'b56'],
  ['phlm', 'phm', 'flm', 'filemone', 'philemon', 'filemon', 'b57'],
  ['heb', 'he', 'eb', 'ebrei', 'hebrews', 'hebreos', 'hebreux', 'b58'],
  ['jas', 'jm', 'gc', 'giacomo', 'james', 'santiago', 'jacques', 'b59'],
  ['1pet', '1pe', '1pt', '1 pietro', '1 peter', '1 pedro', '1 pierre', 'b60'],
  ['2pet', '2pe', '2pt', '2 pietro', '2 peter', '2 pedro', '2 pierre', 'b61'],
  ['1john', '1jn', '1gv', '1 giovanni', '1 john', '1 juan', '1 jean', 'b62'],
  ['2john', '2jn', '2gv', '2 giovanni', '2 john', '2 juan', '2 jean', 'b63'],
  ['3john', '3jn', '3gv', '3 giovanni', '3 john', '3 juan', '3 jean', 'b64'],
  ['jude', 'jud', 'gd', 'giuda', 'judas', 'b65'],
  ['rev', 're', 'ap', 'apocalisse', 'revelation', 'apocalipsis', 'apocalypse', 'offenbarung', 'b66'],
];

function stripBookTitlePrefixes(raw: string): string {
  return normalizeLookupText(raw)
    .replace(/\./g, '')
    .replace(
      /^(?:gospel of|the gospel of|gospel according to|vangelo di|vangelo secondo|evangelio segun|evangelio de|evangile selon|evangelium nach|santo|santa|san|saint|st)\s+/i,
      '',
    )
    .replace(/^(?:san|saint|st)\s+/i, '')
    .trim();
}

function resolveCanonicalBookIndex(raw: string, allowPrefix = true): number | null {
  const norm = stripBookTitlePrefixes(raw);
  if (!norm) return null;
  for (let i = 0; i < CANONICAL_BOOK_ALIASES.length; i += 1) {
    if (CANONICAL_BOOK_ALIASES[i]!.includes(norm)) return i;
  }
  if (allowPrefix && norm.length >= 3) {
    for (let i = 0; i < CANONICAL_BOOK_ALIASES.length; i += 1) {
      if (CANONICAL_BOOK_ALIASES[i]!.some((alias) => alias.length >= 3 && alias.startsWith(norm))) {
        return i;
      }
    }
  }
  return null;
}

export function getCanonicalAliasesForBook(
  book: Pick<StoredBibleBook, 'id' | 'name' | 'aliases'>,
): string[] {
  const idx =
    resolveCanonicalBookIndex(book.id, false) ??
    resolveCanonicalBookIndex(book.name, false) ??
    book.aliases
      .map((a) => resolveCanonicalBookIndex(a, false))
      .find((v): v is number => v !== null) ??
    null;
  const merged = new Set(book.aliases.map((a) => a.toLowerCase()));
  if (idx !== null) {
    for (const alias of CANONICAL_BOOK_ALIASES[idx]!) {
      merged.add(alias);
    }
  }
  return [...merged];
}

export function findBookByQuery(books: StoredBibleBook[], query: string): StoredBibleBook | null {
  const norm = normalizeLookupText(query).replace(/\./g, '');
  if (!norm) return null;

  // 1. Exact ID, name, or alias match
  for (const book of books) {
    if (
      normalizeLookupText(book.id) === norm ||
      normalizeLookupText(book.name) === norm ||
      book.aliases.some((a) => normalizeLookupText(a) === norm)
    ) {
      return book;
    }
  }

  // 2. Exact cross-language canonical match BEFORE loose prefix matching
  // (Prevents e.g. "jo" or "john" from accidentally matching "Job" earlier in the book list.)
  const exactCanonicalIdx = resolveCanonicalBookIndex(norm, false);
  if (exactCanonicalIdx !== null) {
    for (const book of books) {
      if (
        resolveCanonicalBookIndex(book.id, false) === exactCanonicalIdx ||
        resolveCanonicalBookIndex(book.name, false) === exactCanonicalIdx ||
        book.aliases.some((a) => resolveCanonicalBookIndex(a, false) === exactCanonicalIdx)
      ) {
        return book;
      }
    }
  }

  // 3. Prefix match on name or alias
  if (norm.length >= 2) {
    for (const book of books) {
      if (
        normalizeLookupText(book.name).startsWith(norm) ||
        book.aliases.some((a) => normalizeLookupText(a).startsWith(norm))
      ) {
        return book;
      }
    }
  }

  // 4. Canonical prefix match & 66-book canonical index fallback
  const canonicalIdx = exactCanonicalIdx ?? resolveCanonicalBookIndex(norm, true);
  if (canonicalIdx !== null) {
    for (const book of books) {
      if (
        resolveCanonicalBookIndex(book.id) === canonicalIdx ||
        resolveCanonicalBookIndex(book.name) === canonicalIdx ||
        book.aliases.some((a) => resolveCanonicalBookIndex(a) === canonicalIdx)
      ) {
        return book;
      }
    }
    if (books.length === 66 && books[canonicalIdx]) {
      return books[canonicalIdx]!;
    }
  }
  return null;
}
