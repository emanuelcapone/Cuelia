import type { FastifyInstance } from 'fastify';
import type {
  BibleBookSummary,
  BibleImportFormat,
  BiblePassageResult,
  BibleVerse,
} from '../../../../../packages/contracts/src/index.js';
import type { AuthService } from '../auth/auth-service.js';
import { createAuthGuards } from '../auth/auth-plugin.js';
import {
  findBookByQuery,
  getCanonicalAliasesForBook,
  normalizeLookupText,
  parseBibleImport,
  parseBibleReference,
} from './bible-parser.js';
import type { BibleRepository } from './bible-repository.js';

export async function registerBiblePlugin(
  app: FastifyInstance,
  authService: AuthService,
  bibleRepo: BibleRepository,
) {
  const { requireAuth, requirePermission } = createAuthGuards(authService);

  async function resolveTargetWorkspace(
    ownWorkspaceId: string,
    requestedWorkspaceId?: string,
  ): Promise<{ targetWs: string; accessible: string[] } | null> {
    const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
    const targetWs = requestedWorkspaceId?.trim() || ownWorkspaceId;
    if (!accessible.includes(targetWs)) return null;
    return { targetWs, accessible };
  }

  app.get<{ Querystring: { workspaceId?: string } }>(
    '/api/v1/bible/translations',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const resolved = await resolveTargetWorkspace(
        request.cueliaSession!.user.workspaceId,
        request.query.workspaceId,
      );
      if (!resolved) return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });

      const translations = await bibleRepo.listTranslations(resolved.targetWs);
      return { workspaceId: resolved.targetWs, translations };
    },
  );

  app.get<{ Params: { id: string }; Querystring: { workspaceId?: string } }>(
    '/api/v1/bible/translations/:id/books',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const resolved = await resolveTargetWorkspace(
        request.cueliaSession!.user.workspaceId,
        request.query.workspaceId,
      );
      if (!resolved) return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });

      const translation = await bibleRepo.findTranslation(request.params.id, resolved.accessible);
      if (!translation) return reply.code(404).send({ error: 'BIBLE_NOT_FOUND' });

      const books: BibleBookSummary[] = translation.books.map((b) => ({
        id: b.id,
        name: b.name,
        aliases: getCanonicalAliasesForBook(b),
        chapters: Object.keys(b.chapters)
          .map((n) => Number.parseInt(n, 10))
          .filter((n) => Number.isFinite(n))
          .sort((a, bNum) => a - bNum),
      }));

      return { translationId: translation.id, books };
    },
  );

  app.get<{
    Params: { id: string };
    Querystring: {
      workspaceId?: string;
      ref?: string;
      book?: string;
      chapter?: string;
      from?: string;
      to?: string;
    };
  }>(
    '/api/v1/bible/translations/:id/passage',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const resolved = await resolveTargetWorkspace(
        request.cueliaSession!.user.workspaceId,
        request.query.workspaceId,
      );
      if (!resolved) return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });

      const translation = await bibleRepo.findTranslation(request.params.id, resolved.accessible);
      if (!translation) return reply.code(404).send({ error: 'BIBLE_NOT_FOUND' });

      let bookQuery = request.query.book?.trim() ?? '';
      let chapterNum = request.query.chapter ? Number.parseInt(request.query.chapter, 10) : NaN;
      let fromVerse = request.query.from ? Number.parseInt(request.query.from, 10) : undefined;
      let toVerse = request.query.to ? Number.parseInt(request.query.to, 10) : undefined;

      if (request.query.ref && request.query.ref.trim().length > 0) {
        const parsed = parseBibleReference(request.query.ref);
        if (!parsed) {
          return reply.code(400).send({ error: 'INVALID_REFERENCE' });
        }
        bookQuery = parsed.bookQuery;
        chapterNum = parsed.chapter;
        fromVerse = parsed.startVerse;
        toVerse = parsed.endVerse;
      }

      const book = findBookByQuery(translation.books, bookQuery);
      if (!book || !Number.isFinite(chapterNum)) {
        return reply.code(404).send({ error: 'PASSAGE_NOT_FOUND' });
      }

      const chapterMap = book.chapters[String(chapterNum)];
      if (!chapterMap) {
        return reply.code(404).send({ error: 'PASSAGE_NOT_FOUND' });
      }

      const allVerseNums = Object.keys(chapterMap)
        .map((n) => Number.parseInt(n, 10))
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);

      const start = fromVerse ?? allVerseNums[0] ?? 1;
      const end = toVerse ?? (fromVerse ?? allVerseNums[allVerseNums.length - 1] ?? start);

      const verses: BibleVerse[] = [];
      for (const vNum of allVerseNums) {
        if (vNum >= start && vNum <= end) {
          const text = chapterMap[String(vNum)];
          if (text) {
            verses.push({
              bookId: book.id,
              bookName: book.name,
              chapter: chapterNum,
              verse: vNum,
              text,
            });
          }
        }
      }

      if (verses.length === 0) {
        return reply.code(404).send({ error: 'PASSAGE_NOT_FOUND' });
      }

      const actualStart = verses[0]!.verse;
      const actualEnd = verses[verses.length - 1]!.verse;
      const versePart = actualStart === actualEnd ? `${actualStart}` : `${actualStart}-${actualEnd}`;
      const passage: BiblePassageResult = {
        translationId: translation.id,
        translationCode: translation.code,
        translationName: translation.name,
        bookId: book.id,
        bookName: book.name,
        chapter: chapterNum,
        startVerse: actualStart,
        endVerse: actualEnd,
        reference: `${book.name} ${chapterNum}:${versePart}`,
        verses,
      };

      return { passage };
    },
  );

  app.get<{ Params: { id: string }; Querystring: { workspaceId?: string; q?: string } }>(
    '/api/v1/bible/translations/:id/search',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const resolved = await resolveTargetWorkspace(
        request.cueliaSession!.user.workspaceId,
        request.query.workspaceId,
      );
      if (!resolved) return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });

      const translation = await bibleRepo.findTranslation(request.params.id, resolved.accessible);
      if (!translation) return reply.code(404).send({ error: 'BIBLE_NOT_FOUND' });

      const query = normalizeLookupText(request.query.q ?? '');
      if (query.length < 2) {
        return { translationId: translation.id, results: [] };
      }

      const terms = query.split(' ').filter(Boolean);
      const results: BibleVerse[] = [];

      for (const book of translation.books) {
        const chapterNums = Object.keys(book.chapters).sort(
          (a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10),
        );
        for (const chapKey of chapterNums) {
          const versesObj = book.chapters[chapKey]!;
          const verseNums = Object.keys(versesObj).sort(
            (a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10),
          );
          for (const vKey of verseNums) {
            const text = versesObj[vKey]!;
            const haystack = normalizeLookupText(`${book.name} ${chapKey}:${vKey} ${text}`);
            if (terms.every((term) => haystack.includes(term))) {
              results.push({
                bookId: book.id,
                bookName: book.name,
                chapter: Number.parseInt(chapKey, 10),
                verse: Number.parseInt(vKey, 10),
                text,
              });
              if (results.length >= 50) {
                return { translationId: translation.id, results };
              }
            }
          }
        }
      }

      return { translationId: translation.id, results };
    },
  );

  app.post<{ Body: Record<string, unknown> }>(
    '/api/v1/bible/translations/import',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const requestedWs =
        typeof request.body?.workspaceId === 'string' ? request.body.workspaceId : undefined;
      const resolved = await resolveTargetWorkspace(
        request.cueliaSession!.user.workspaceId,
        requestedWs,
      );
      if (!resolved) return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });

      const rawFormat = String(request.body?.format ?? 'auto');
      const format: BibleImportFormat =
        rawFormat === 'json' || rawFormat === 'zefania_xml' || rawFormat === 'osis_xml'
          ? rawFormat
          : 'auto';
      const content = typeof request.body?.content === 'string' ? request.body.content : '';

      try {
        const parsed = parseBibleImport({
          format,
          content,
          code: typeof request.body?.code === 'string' ? request.body.code : undefined,
          name: typeof request.body?.name === 'string' ? request.body.name : undefined,
          language: typeof request.body?.language === 'string' ? request.body.language : undefined,
        });

        const summary = await bibleRepo.createCustom({
          workspaceId: resolved.targetWs,
          createdByUserId: request.cueliaSession!.user.id,
          ...parsed,
        });

        return reply.code(201).send({ translation: summary });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'IMPORT_FAILED';
        return reply.code(400).send({ error: 'BIBLE_IMPORT_FAILED', message });
      }
    },
  );

  app.patch<{ Params: { id: string }; Body: Record<string, unknown> }>(
    '/api/v1/bible/translations/:id',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      const body = request.body ?? {};
      const patch: { code?: string; name?: string; language?: string } = {};
      if (typeof body.name === 'string') {
        const name = body.name.trim().slice(0, 120);
        if (!name) return reply.code(400).send({ error: 'INVALID_BIBLE_METADATA' });
        patch.name = name;
      }
      if (typeof body.code === 'string') {
        const code = body.code
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 16);
        if (!code) return reply.code(400).send({ error: 'INVALID_BIBLE_METADATA' });
        patch.code = code;
      }
      if (typeof body.language === 'string') {
        const language = body.language.trim().toLowerCase().slice(0, 16);
        if (!language) return reply.code(400).send({ error: 'INVALID_BIBLE_METADATA' });
        patch.language = language;
      }
      if (Object.keys(patch).length === 0) {
        return reply.code(400).send({ error: 'INVALID_BIBLE_METADATA' });
      }
      const updated = await bibleRepo.updateCustom(request.params.id, accessible, patch);
      if (!updated) {
        return reply.code(404).send({ error: 'BIBLE_NOT_FOUND' });
      }
      return { translation: updated };
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/v1/bible/translations/:id',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      const deleted = await bibleRepo.deleteCustom(request.params.id, accessible);
      if (!deleted) {
        return reply.code(404).send({ error: 'BIBLE_NOT_FOUND' });
      }
      return reply.code(204).send();
    },
  );
}
