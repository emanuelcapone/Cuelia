import type { Schedule, ScheduleInput } from '../../../../packages/contracts/src/index';
import { apiFetch } from './auth-api';

export async function listSchedules(params: {
  workspaceId: string;
  query?: string;
  includeArchived?: boolean;
}): Promise<{ workspaceId: string; schedules: Schedule[] }> {
  const search = new URLSearchParams();
  search.set('workspaceId', params.workspaceId);
  if (params.query?.trim()) search.set('q', params.query.trim());
  if (params.includeArchived) search.set('includeArchived', 'true');
  const { data } = await apiFetch<{ workspaceId: string; schedules: Schedule[] }>(
    `/api/v1/schedules?${search.toString()}`,
  );
  return data;
}

export async function createSchedule(
  workspaceId: string,
  input: ScheduleInput,
): Promise<Schedule> {
  const { data } = await apiFetch<{ schedule: Schedule }>('/api/v1/schedules', {
    method: 'POST',
    body: JSON.stringify({ ...input, workspaceId }),
  });
  return data.schedule;
}

export async function updateSchedule(
  id: string,
  input: ScheduleInput,
  expectedVersion?: number,
): Promise<Schedule> {
  const { data } = await apiFetch<{ schedule: Schedule }>(
    `/api/v1/schedules/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        ...input,
        ...(expectedVersion !== undefined ? { expectedVersion } : {}),
      }),
    },
  );
  return data.schedule;
}

export async function duplicateSchedule(id: string): Promise<Schedule> {
  const { data } = await apiFetch<{ schedule: Schedule }>(
    `/api/v1/schedules/${encodeURIComponent(id)}/duplicate`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );
  return data.schedule;
}

export async function setScheduleArchived(id: string, archived: boolean): Promise<Schedule> {
  const { data } = await apiFetch<{ schedule: Schedule }>(
    `/api/v1/schedules/${encodeURIComponent(id)}/archive`,
    {
      method: 'PATCH',
      body: JSON.stringify({ archived }),
    },
  );
  return data.schedule;
}
