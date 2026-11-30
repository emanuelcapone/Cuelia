import type {
  BibleBookSummary,
  BibleImportFormat,
  BiblePassageResult,
  BibleTranslationSummary,
  BibleVerse,
} from '../../../../packages/contracts/src/index';
import { apiFetch } from './auth-api';

export async function listBibleTranslations(
  workspaceId: string,
): Promise<BibleTranslationSummary[]> {
  const res = await apiFetch<{ translations: BibleTranslationSummary[] }>(
    `/api/v1/bible/translations?workspaceId=${encodeURIComponent(workspaceId)}`,
  );
  return res.data.translations;
}

export async function listBibleBooks(
  translationId: string,
  workspaceId: string,
): Promise<BibleBookSummary[]> {
  const res = await apiFetch<{ books: BibleBookSummary[] }>(
    `/api/v1/bible/translations/${encodeURIComponent(translationId)}/books?workspaceId=${encodeURIComponent(workspaceId)}`,
  );
  return res.data.books;
}

export async function fetchBiblePassage(input: {
  translationId: string;
  workspaceId: string;
  ref?: string;
  book?: string;
  chapter?: number;
  from?: number;
  to?: number;
}): Promise<BiblePassageResult> {
  const params = new URLSearchParams({ workspaceId: input.workspaceId });
  if (input.ref) params.set('ref', input.ref);
  if (input.book) params.set('book', input.book);
  if (input.chapter !== undefined) params.set('chapter', String(input.chapter));
  if (input.from !== undefined) params.set('from', String(input.from));
  if (input.to !== undefined) params.set('to', String(input.to));

  const res = await apiFetch<{ passage: BiblePassageResult }>(
    `/api/v1/bible/translations/${encodeURIComponent(input.translationId)}/passage?${params.toString()}`,
  );
  return res.data.passage;
}

export async function searchBibleVerses(
  translationId: string,
  workspaceId: string,
  query: string,
): Promise<BibleVerse[]> {
  const params = new URLSearchParams({ workspaceId, q: query });
  const res = await apiFetch<{ results: BibleVerse[] }>(
    `/api/v1/bible/translations/${encodeURIComponent(translationId)}/search?${params.toString()}`,
  );
  return res.data.results;
}

export async function importBibleTranslation(input: {
  workspaceId: string;
  format: BibleImportFormat;
  content: string;
  code?: string;
  name?: string;
  language?: string;
}): Promise<BibleTranslationSummary> {
  const res = await apiFetch<{ translation: BibleTranslationSummary }>(
    '/api/v1/bible/translations/import',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return res.data.translation;
}

export async function updateBibleTranslation(
  id: string,
  patch: { name?: string; code?: string; language?: string },
): Promise<BibleTranslationSummary> {
  const res = await apiFetch<{ translation: BibleTranslationSummary }>(
    `/api/v1/bible/translations/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return res.data.translation;
}

export async function deleteBibleTranslation(id: string): Promise<void> {
  await apiFetch<void>(`/api/v1/bible/translations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
