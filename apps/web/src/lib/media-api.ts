import type { ImageFitMode, MediaAsset } from '../../../../packages/contracts/src/index';
import { apiFetch } from './auth-api';

export async function listMediaAssets(workspaceId: string, query = ''): Promise<MediaAsset[]> {
  const params = new URLSearchParams({ workspaceId });
  if (query.trim()) params.set('q', query.trim());
  const res = await apiFetch<{ assets: MediaAsset[] }>(`/api/v1/media?${params.toString()}`);
  return res.data.assets;
}

export async function uploadMediaAsset(input: {
  workspaceId: string;
  title: string;
  fileName: string;
  dataBase64: string;
  fitMode: ImageFitMode;
  tags: string[];
}): Promise<MediaAsset> {
  const res = await apiFetch<{ asset: MediaAsset }>('/api/v1/media', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.data.asset;
}

export async function updateMediaAsset(
  id: string,
  patch: { title?: string; fitMode?: ImageFitMode; tags?: string[] },
): Promise<MediaAsset> {
  const res = await apiFetch<{ asset: MediaAsset }>(`/api/v1/media/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return res.data.asset;
}

export async function deleteMediaAsset(id: string): Promise<void> {
  await apiFetch<void>(`/api/v1/media/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
