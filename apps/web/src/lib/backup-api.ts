import type {
  WorkspaceBackupBundle,
  WorkspaceBackupRestoreResult,
} from '../../../../packages/contracts/src/index';
import { apiFetch } from './auth-api';

export async function exportWorkspaceBackup(workspaceId: string): Promise<WorkspaceBackupBundle> {
  const { data } = await apiFetch<{ backup: WorkspaceBackupBundle }>(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/backup`,
  );
  return data.backup;
}

export async function restoreWorkspaceBackup(
  workspaceId: string,
  backup: unknown,
): Promise<WorkspaceBackupRestoreResult> {
  const { data } = await apiFetch<{ result: WorkspaceBackupRestoreResult }>(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/backup/restore`,
    {
      method: 'POST',
      body: JSON.stringify(backup),
    },
  );
  return data.result;
}
