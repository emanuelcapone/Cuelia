import type { FastifyInstance } from 'fastify';
import {
  type AutomationMode,
  type SttProviderId,
} from '../../../../../packages/contracts/src/index.js';
import type { AuthService } from '../auth/auth-service.js';
import { createAuthGuards } from '../auth/auth-plugin.js';
import { liveCommandStatus, type LiveCommandService } from '../live/live-command-service.js';

export async function registerAutomationPlugin(
  app: FastifyInstance,
  authService: AuthService,
  commands: LiveCommandService,
): Promise<void> {
  const { requirePermission } = createAuthGuards(authService);
  const requireLiveControl = requirePermission('live:control');

  app.post('/api/v1/automation/config', { preHandler: [requireLiveControl] }, async (request, reply) => {
    const body = (request.body ?? {}) as {
      workspaceId?: string;
      mode?: AutomationMode;
      provider?: SttProviderId;
      language?: string;
      confidenceThreshold?: number;
      allowSectionJumps?: boolean;
    };

    const result = await commands.execute(request.cueliaSession!, {
      workspaceId: body.workspaceId,
      action: 'set_automation',
        automation: {
          mode: body.mode,
          provider: body.provider,
          language: body.language,
          confidenceThreshold: body.confidenceThreshold,
          allowSectionJumps: body.allowSectionJumps,
        },
    });

    if (!result.ok) {
      return reply.code(liveCommandStatus(result.error)).send({
        error: result.error === 'FORBIDDEN_WORKSPACE' ? 'WORKSPACE_FORBIDDEN' : result.error,
      });
    }

    return reply.send({ state: result.state });
  });

  app.post(
    '/api/v1/automation/transcript',
    { preHandler: [requireLiveControl] },
    async (request, reply) => {
      const body = (request.body ?? {}) as {
        workspaceId?: string;
        text?: string;
        transcript?: string;
        final?: boolean;
        provider?: SttProviderId;
      };

      const transcriptText =
        typeof body.text === 'string' && body.text.trim().length > 0
          ? body.text
          : typeof body.transcript === 'string'
            ? body.transcript
            : '';

      const result = await commands.execute(request.cueliaSession!, {
          workspaceId: body.workspaceId,
          action: 'ingest_transcript',
          transcript: {
            text: transcriptText,
            final: Boolean(body.final),
            provider: body.provider,
          },
      });

      if (!result.ok) {
        return reply.code(liveCommandStatus(result.error)).send({
          error: result.error === 'FORBIDDEN_WORKSPACE' ? 'WORKSPACE_FORBIDDEN' : result.error,
        });
      }

      return reply.send({
        state: result.state,
        automation: result.state?.automation,
      });
    },
  );
}

