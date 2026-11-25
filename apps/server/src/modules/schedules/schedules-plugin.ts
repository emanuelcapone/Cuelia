import type { FastifyInstance } from 'fastify';
import type { AuthService } from '../auth/auth-service.js';
import { createAuthGuards } from '../auth/auth-plugin.js';
import type { ScheduleRepository } from './schedule-repository.js';
import { validateScheduleInput } from './schedule-validator.js';

export async function registerSchedulesPlugin(
  app: FastifyInstance,
  authService: AuthService,
  scheduleRepo: ScheduleRepository,
) {
  const { requireAuth, requirePermission } = createAuthGuards(authService);

  async function resolveAuthorizedWorkspace(
    ownWorkspaceId: string,
    requestedWorkspaceId?: string,
  ): Promise<string | null> {
    const target = requestedWorkspaceId?.trim() || ownWorkspaceId;
    const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
    return accessible.includes(target) ? target : null;
  }

  app.get<{
    Querystring: {
      workspaceId?: string;
      q?: string;
      includeArchived?: string;
    };
  }>('/api/v1/schedules', { preHandler: [requireAuth] }, async (request, reply) => {
    const workspaceId = await resolveAuthorizedWorkspace(
      request.cueliaSession!.user.workspaceId,
      request.query.workspaceId,
    );
    if (!workspaceId) {
      return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
    }

    const schedules = await scheduleRepo.listSchedules({
      workspaceId,
      query: request.query.q,
      includeArchived: request.query.includeArchived === 'true',
    });

    return { workspaceId, schedules };
  });

  app.get<{ Params: { id: string } }>(
    '/api/v1/schedules/:id',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const existing = await scheduleRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'SCHEDULE_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'SCHEDULE_NOT_FOUND' });
      }
      return { schedule: existing };
    },
  );

  app.post(
    '/api/v1/schedules',
    { preHandler: [requirePermission('schedule:write')] },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      const workspaceId = await resolveAuthorizedWorkspace(
        request.cueliaSession!.user.workspaceId,
        typeof body.workspaceId === 'string' ? body.workspaceId : undefined,
      );
      if (!workspaceId) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }

      const validation = validateScheduleInput(body);
      if (!validation.ok) {
        return reply.code(400).send({ error: 'INVALID_SCHEDULE', message: validation.message });
      }

      const created = await scheduleRepo.createSchedule({
        workspaceId,
        createdByUserId: request.cueliaSession!.user.id,
        data: validation.data,
      });

      return reply.code(201).send({ schedule: created });
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/api/v1/schedules/:id',
    { preHandler: [requirePermission('schedule:write')] },
    async (request, reply) => {
      const existing = await scheduleRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'SCHEDULE_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'SCHEDULE_NOT_FOUND' });
      }

      const body = (request.body ?? {}) as Record<string, unknown>;
      const validation = validateScheduleInput(body);
      if (!validation.ok) {
        return reply.code(400).send({ error: 'INVALID_SCHEDULE', message: validation.message });
      }

      const expectedVersion =
        typeof body.expectedVersion === 'number' && Number.isInteger(body.expectedVersion)
          ? body.expectedVersion
          : undefined;

      const updated = await scheduleRepo.updateSchedule({
        id: existing.id,
        data: validation.data,
        expectedVersion,
      });

      if (!updated.ok) {
        if (updated.code === 'VERSION_CONFLICT') {
          return reply.code(409).send({
            error: 'VERSION_CONFLICT',
            message: 'The schedule was modified by another session. Reload before saving.',
          });
        }
        return reply.code(404).send({ error: 'SCHEDULE_NOT_FOUND' });
      }

      return { schedule: updated.schedule };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/api/v1/schedules/:id/duplicate',
    { preHandler: [requirePermission('schedule:write')] },
    async (request, reply) => {
      const existing = await scheduleRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'SCHEDULE_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'SCHEDULE_NOT_FOUND' });
      }

      const copySuffix = request.cueliaSession!.user.locale === 'en' ? 'Copy' : 'Copia';
      const duplicated = await scheduleRepo.duplicateSchedule({
        id: existing.id,
        createdByUserId: request.cueliaSession!.user.id,
        copySuffix,
      });

      if (!duplicated) {
        return reply.code(404).send({ error: 'SCHEDULE_NOT_FOUND' });
      }
      return reply.code(201).send({ schedule: duplicated });
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/api/v1/schedules/:id/archive',
    { preHandler: [requirePermission('schedule:write')] },
    async (request, reply) => {
      const existing = await scheduleRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'SCHEDULE_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'SCHEDULE_NOT_FOUND' });
      }

      const body = (request.body ?? {}) as Record<string, unknown>;
      if (typeof body.archived !== 'boolean') {
        return reply.code(400).send({ error: 'INVALID_INPUT' });
      }

      const updated = await scheduleRepo.setArchived(existing.id, body.archived);
      return { schedule: updated };
    },
  );
}
