import type { FastifyInstance } from 'fastify';
import type { Server } from 'socket.io';
import {
  hasPermission,
  type AutomationMode,
  type SttProviderId,
} from '../../../../../packages/contracts/src/index.js';
import type { AuthService } from '../auth/auth-service.js';
import { createAuthGuards } from '../auth/auth-plugin.js';
import type { LiveHub } from '../live/live-hub.js';
import type { LiveStateRepository } from '../live/live-state-repository.js';

export async function registerAutomationPlugin(
  app: FastifyInstance,
  authService: AuthService,
  liveHub: LiveHub,
  liveStateRepo: LiveStateRepository,
  getIo: () => Server | null,
): Promise<void> {
  const { requirePermission } = createAuthGuards(authService);
  const requireLiveControl = requirePermission('live:control');

  app.post('/api/v1/automation/config', { preHandler: [requireLiveControl] }, async (request, reply) => {
    const authUser = request.cueliaSession!.user;
    const body = (request.body ?? {}) as {
      workspaceId?: string;
      mode?: AutomationMode;
      provider?: SttProviderId;
      language?: string;
      confidenceThreshold?: number;
      allowSectionJumps?: boolean;
    };

    const targetWorkspaceId =
      typeof body.workspaceId === 'string' && body.workspaceId.trim().length > 0
        ? body.workspaceId.trim()
        : authUser.workspaceId;

    const allowedWorkspaces = await authService.userRepo.getAccessibleWorkspaceIds(
      authUser.workspaceId,
    );
    if (!allowedWorkspaces.includes(targetWorkspaceId)) {
      return reply.code(403).send({ error: 'WORKSPACE_FORBIDDEN' });
    }

    const wsConfig = await authService.userRepo.findWorkspaceById(targetWorkspaceId);
    if (authUser.role === 'remote' && wsConfig && !wsConfig.allowRemoteControl) {
      return reply.code(403).send({ error: 'REMOTE_CONTROL_DISABLED' });
    }

    const result = liveHub.executeCommand({
      workspaceId: targetWorkspaceId,
      logoTitle: wsConfig?.name ?? 'Cuelia',
      actorName: authUser.name,
      payload: {
        workspaceId: targetWorkspaceId,
        action: 'set_automation',
        automation: {
          mode: body.mode,
          provider: body.provider,
          language: body.language,
          confidenceThreshold: body.confidenceThreshold,
          allowSectionJumps: body.allowSectionJumps,
        },
      },
    });

    if (!result.ok) {
      return reply.code(400).send({ error: result.error });
    }

    await liveStateRepo.save(result.state);
    const io = getIo();
    if (io) {
      io.to(`workspace:${targetWorkspaceId}:directors`).emit('live:state', result.state);
      io.to(`workspace:${targetWorkspaceId}:displays`).emit('live:state', result.state);
    }

    return reply.send({ state: result.state });
  });

  app.post(
    '/api/v1/automation/transcript',
    { preHandler: [requireLiveControl] },
    async (request, reply) => {
      const authUser = request.cueliaSession!.user;
      if (!hasPermission(authUser.role, 'live:control')) {
        return reply.code(403).send({ error: 'FORBIDDEN' });
      }

      const body = (request.body ?? {}) as {
        workspaceId?: string;
        text?: string;
        transcript?: string;
        final?: boolean;
        provider?: SttProviderId;
      };

      const targetWorkspaceId =
        typeof body.workspaceId === 'string' && body.workspaceId.trim().length > 0
          ? body.workspaceId.trim()
          : authUser.workspaceId;

      const allowedWorkspaces = await authService.userRepo.getAccessibleWorkspaceIds(
        authUser.workspaceId,
      );
      if (!allowedWorkspaces.includes(targetWorkspaceId)) {
        return reply.code(403).send({ error: 'WORKSPACE_FORBIDDEN' });
      }

      const wsConfig = await authService.userRepo.findWorkspaceById(targetWorkspaceId);
      if (authUser.role === 'remote' && wsConfig && !wsConfig.allowRemoteControl) {
        return reply.code(403).send({ error: 'REMOTE_CONTROL_DISABLED' });
      }

      const transcriptText =
        typeof body.text === 'string' && body.text.trim().length > 0
          ? body.text
          : typeof body.transcript === 'string'
            ? body.transcript
            : '';

      const result = liveHub.executeCommand({
        workspaceId: targetWorkspaceId,
        logoTitle: wsConfig?.name ?? 'Cuelia',
        actorName: authUser.name,
        payload: {
          workspaceId: targetWorkspaceId,
          action: 'ingest_transcript',
          transcript: {
            text: transcriptText,
            final: Boolean(body.final),
            provider: body.provider,
          },
        },
      });

      if (!result.ok) {
        return reply.code(400).send({ error: result.error });
      }

      await liveStateRepo.save(result.state);
      const io = getIo();
      if (io) {
        io.to(`workspace:${targetWorkspaceId}:directors`).emit('live:state', result.state);
        io.to(`workspace:${targetWorkspaceId}:displays`).emit('live:state', result.state);
      }

      return reply.send({
        state: result.state,
        automation: result.state.automation,
      });
    },
  );
}

