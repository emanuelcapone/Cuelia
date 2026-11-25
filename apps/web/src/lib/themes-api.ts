import type {
  PresentationTheme,
  PresentationThemeInput,
} from '../../../../packages/contracts/src/index';
import { apiFetch } from './auth-api';

export async function listThemes(workspaceId: string): Promise<PresentationTheme[]> {
  const res = await apiFetch<{ themes: PresentationTheme[] }>(
    `/api/v1/themes?workspaceId=${encodeURIComponent(workspaceId)}`,
  );
  return res.data.themes;
}

export async function createTheme(
  workspaceId: string,
  input: PresentationThemeInput,
): Promise<PresentationTheme> {
  const res = await apiFetch<{ theme: PresentationTheme }>('/api/v1/themes', {
    method: 'POST',
    body: JSON.stringify({ ...input, workspaceId }),
  });
  return res.data.theme;
}

export async function updateTheme(
  id: string,
  expectedVersion: number,
  input: PresentationThemeInput,
): Promise<PresentationTheme> {
  const res = await apiFetch<{ theme: PresentationTheme }>(`/api/v1/themes/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ ...input, expectedVersion }),
  });
  return res.data.theme;
}

export async function setDefaultTheme(id: string): Promise<PresentationTheme> {
  const res = await apiFetch<{ theme: PresentationTheme }>(
    `/api/v1/themes/${encodeURIComponent(id)}/default`,
    { method: 'POST', body: '{}' },
  );
  return res.data.theme;
}

export async function deleteTheme(id: string): Promise<void> {
  await apiFetch<void>(`/api/v1/themes/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
