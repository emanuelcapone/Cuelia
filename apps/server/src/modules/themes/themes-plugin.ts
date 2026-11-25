import type { FastifyInstance } from 'fastify';
import type { AuthService } from '../auth/auth-service.js';
import { createAuthGuards } from '../auth/auth-plugin.js';
import type { MediaRepository } from '../media/media-repository.js';
import type { ThemeRepository } from './theme-repository.js';
import { validateThemeInput } from './theme-validator.js';

export async function registerThemesPlugin(
  app: FastifyInstance,
  authService: AuthService,
  themeRepo: ThemeRepository,
  mediaRepo: MediaRepository,
) {
  const { requireAuth, requirePermission } = createAuthGuards(authService);

  async function resolveTargetWorkspace(
    ownWorkspaceId: string,
    requestedWorkspaceId?: string,
  ): Promise<string | null> {
    const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
    const target = requestedWorkspaceId?.trim() || ownWorkspaceId;
    return accessible.includes(target) ? target : null;
  }

  async function verifyBackgroundImageOwnership(
    workspaceId: string,
    imageId: string | null,
  ): Promise<boolean> {
    if (!imageId) return true;
    const asset = await mediaRepo.findById(imageId);
    return Boolean(asset && asset.workspaceId === workspaceId);
  }

  app.get<{ Querystring: { workspaceId?: string } }>(
    '/api/v1/themes',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const targetWs = await resolveTargetWorkspace(
        request.cueliaSession!.user.workspaceId,
        request.query.workspaceId,
      );
      if (!targetWs) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }
      const themes = await themeRepo.listByWorkspace(targetWs);
      return { workspaceId: targetWs, themes };
    },
  );

  app.post<{ Body: Record<string, unknown> }>(
    '/api/v1/themes',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const requestedWs =
        typeof request.body?.workspaceId === 'string' ? request.body.workspaceId : undefined;
      const targetWs = await resolveTargetWorkspace(
        request.cueliaSession!.user.workspaceId,
        requestedWs,
      );
      if (!targetWs) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }

      const validated = validateThemeInput(request.body);
      if (!validated.ok) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', message: validated.message });
      }

      const [mainBgOk, stageBgOk] = await Promise.all([
        verifyBackgroundImageOwnership(targetWs, validated.data.mainStyle.backgroundImageId),
        verifyBackgroundImageOwnership(targetWs, validated.data.stageStyle.backgroundImageId),
      ]);
      if (!mainBgOk || !stageBgOk) {
        return reply.code(400).send({
          error: 'INVALID_BACKGROUND_IMAGE',
          message: 'Background image must belong to the target workspace.',
        });
      }

      const created = await themeRepo.create({
        workspaceId: targetWs,
        createdByUserId: request.cueliaSession!.user.id,
        data: validated.data,
      });
      return reply.code(201).send({ theme: created });
    },
  );

  app.patch<{ Params: { id: string }; Body: Record<string, unknown> }>(
    '/api/v1/themes/:id',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const existing = await themeRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'THEME_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'THEME_NOT_FOUND' });
      }

      const validated = validateThemeInput(request.body);
      if (!validated.ok) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', message: validated.message });
      }

      const [mainBgOk, stageBgOk] = await Promise.all([
        verifyBackgroundImageOwnership(
          existing.workspaceId,
          validated.data.mainStyle.backgroundImageId,
        ),
        verifyBackgroundImageOwnership(
          existing.workspaceId,
          validated.data.stageStyle.backgroundImageId,
        ),
      ]);
      if (!mainBgOk || !stageBgOk) {
        return reply.code(400).send({
          error: 'INVALID_BACKGROUND_IMAGE',
          message: 'Background image must belong to the target workspace.',
        });
      }

      const expectedVersion =
        typeof request.body?.expectedVersion === 'number' &&
        Number.isInteger(request.body.expectedVersion)
          ? request.body.expectedVersion
          : existing.version;

      const result = await themeRepo.update({
        id: existing.id,
        expectedVersion,
        data: validated.data,
      });
      if (!result.ok) {
        if (result.reason === 'VERSION_CONFLICT') {
          return reply.code(409).send({ error: 'VERSION_CONFLICT' });
        }
        return reply.code(404).send({ error: 'THEME_NOT_FOUND' });
      }
      return { theme: result.theme };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/api/v1/themes/:id/default',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const existing = await themeRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'THEME_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'THEME_NOT_FOUND' });
      }

      const updated = await themeRepo.setDefault(existing.workspaceId, existing.id);
      return { theme: updated };
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/v1/themes/:id',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const existing = await themeRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'THEME_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'THEME_NOT_FOUND' });
      }

      await themeRepo.delete(existing.id);
      return reply.code(204).send();
    },
  );
}
