import type {
  Song,
  SongImportFormat,
  SongInput,
} from '../../../../packages/contracts/src/index';
import { apiFetch } from './auth-api';

export async function listSongs(params: {
  workspaceId: string;
  query?: string;
  tag?: string;
  language?: string;
  includeArchived?: boolean;
}): Promise<{ songs: Song[]; tags: string[] }> {
  const search = new URLSearchParams();
  search.set('workspaceId', params.workspaceId);
  if (params.query?.trim()) search.set('q', params.query.trim());
  if (params.tag?.trim()) search.set('tag', params.tag.trim());
  if (params.language?.trim()) search.set('language', params.language.trim());
  if (params.includeArchived) search.set('includeArchived', 'true');

  const { data } = await apiFetch<{ songs: Song[]; tags: string[] }>(
    `/api/v1/songs?${search.toString()}`,
  );
  return data;
}

export async function createSong(workspaceId: string, input: SongInput): Promise<Song> {
  const { data } = await apiFetch<{ song: Song }>('/api/v1/songs', {
    method: 'POST',
    body: JSON.stringify({ ...input, workspaceId }),
  });
  return data.song;
}

export async function updateSong(
  songId: string,
  input: SongInput,
  expectedVersion?: number,
): Promise<Song> {
  const { data } = await apiFetch<{ song: Song }>(
    `/api/v1/songs/${encodeURIComponent(songId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        ...input,
        ...(expectedVersion !== undefined ? { expectedVersion } : {}),
      }),
    },
  );
  return data.song;
}

export async function duplicateSong(songId: string): Promise<Song> {
  const { data } = await apiFetch<{ song: Song }>(
    `/api/v1/songs/${encodeURIComponent(songId)}/duplicate`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );
  return data.song;
}

export async function setSongArchived(songId: string, archived: boolean): Promise<Song> {
  const { data } = await apiFetch<{ song: Song }>(
    `/api/v1/songs/${encodeURIComponent(songId)}/archive`,
    {
      method: 'PATCH',
      body: JSON.stringify({ archived }),
    },
  );
  return data.song;
}

export async function importSongs(input: {
  workspaceId: string;
  format: SongImportFormat;
  content: string;
  defaultTitle?: string;
  filename?: string;
}): Promise<{ importedCount: number; songs: Song[] }> {
  const { data } = await apiFetch<{ importedCount: number; songs: Song[] }>(
    '/api/v1/songs/import',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return data;
}

export async function importSongsBatch(input: {
  workspaceId: string;
  format: SongImportFormat;
  files: Array<{ filename: string; content: string }>;
}): Promise<{
  importedCount: number;
  songs: Song[];
  failedFiles: Array<{ filename: string; message: string }>;
}> {
  const { data } = await apiFetch<{
    importedCount: number;
    songs: Song[];
    failedFiles: Array<{ filename: string; message: string }>;
  }>('/api/v1/songs/import-batch', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data;
}
