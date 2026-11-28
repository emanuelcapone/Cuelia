import type { Server } from 'socket.io';
import {
  hasPermission,
  type LiveCommandAck,
  type LiveCommandPayload,
  type SessionInfo,
} from '../../../../../packages/contracts/src/index.js';
import type { AuthService } from '../auth/auth-service.js';
import type { ThemeRepository } from '../themes/theme-repository.js';
import type { LiveHub } from './live-hub.js';
import type { LiveStateRepository } from './live-state-repository.js';

export function liveCommandStatus(error?: string): number {
  if (error === 'UNAUTHORIZED') return 401;
  if (['FORBIDDEN', 'FORBIDDEN_WORKSPACE', 'REMOTE_CONTROL_DISABLED'].includes(error ?? '')) return 403;
  if (error === 'THEME_NOT_FOUND' || error === 'DISPLAY_NOT_FOUND') return 404;
  return 400;
}

// The domain hub sanitizes action-specific values. Reject malformed envelopes on both transports.
function isCommandEnvelope(value: unknown): value is LiveCommandPayload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const body = value as Record<string, unknown>;
  if (body.workspaceId !== undefined && typeof body.workspaceId !== 'string') return false;
  for (const field of ['item', 'countdown', 'announcement', 'automation']) {
    const nested = body[field];
    if (nested !== undefined && nested !== null && (typeof nested !== 'object' || Array.isArray(nested))) return false;
  }
  return true;
}

export function createLiveCommandService(
  authService: AuthService,
  liveHub: LiveHub,
  themeRepo: ThemeRepository,
  liveStateRepo: LiveStateRepository,
  getIo: () => Server | null,
) {
  return {
    async execute(session: SessionInfo | null, payload: unknown): Promise<LiveCommandAck> {
      if (!session) {
        return { ok: false, error: 'UNAUTHORIZED' };
      }
      if (!hasPermission(session.user.role, 'live:control')) {
        return { ok: false, error: 'FORBIDDEN' };
      }
      if (!isCommandEnvelope(payload)) {
        return { ok: false, error: 'INVALID_COMMAND' };
      }

      const cmd = payload as LiveCommandPayload;
      const targetWs =
        typeof cmd.workspaceId === 'string' && cmd.workspaceId.trim().length > 0
          ? cmd.workspaceId.trim()
          : session.user.workspaceId;

      // Re-verify live accessible workspaces so revoked shares take effect immediately.
      const currentAccessible = await authService.userRepo.getAccessibleWorkspaceIds(
        session.user.workspaceId,
      );
      if (!currentAccessible.includes(targetWs)) {
        return { ok: false, error: 'FORBIDDEN_WORKSPACE' };
      }

      const ws = await authService.userRepo.findWorkspaceById(targetWs);
      if (session.user.role === 'remote' && ws && !ws.allowRemoteControl) {
        return { ok: false, error: 'REMOTE_CONTROL_DISABLED', role: session.user.role };
      }

      if (typeof cmd.action !== 'string') return { ok: false, error: 'INVALID_COMMAND' };

      // Resolve theme securely within the target workspace for go_live and set_theme.
      let resolvedTheme = undefined;
      let hasResolvedTheme = false;

      if (themeRepo && cmd.action === 'set_theme') {
        hasResolvedTheme = true;
        if (typeof cmd.themeId === 'string' && cmd.themeId.trim().length > 0) {
          const candidate = await themeRepo.findById(cmd.themeId.trim());
          if (!candidate || candidate.workspaceId !== targetWs) {
            return { ok: false, error: 'THEME_NOT_FOUND', role: session.user.role };
          }
          resolvedTheme = candidate;
        } else {
          resolvedTheme = null;
        }
      } else if (themeRepo && cmd.action === 'go_live') {
        const itemThemeId =
          cmd.item && typeof cmd.item.themeId === 'string' && cmd.item.themeId.trim().length > 0
            ? cmd.item.themeId.trim()
            : null;
        if (itemThemeId) {
          const override = await themeRepo.findById(itemThemeId);
          if (override && override.workspaceId === targetWs) {
            resolvedTheme = override;
            hasResolvedTheme = true;
          }
        } else {
          const currentLive = liveHub.getState(targetWs, ws?.name ?? 'Cuelia');
          if (!currentLive.activeTheme) {
            const defTheme = await themeRepo.findDefaultByWorkspace(targetWs);
            if (defTheme) {
              resolvedTheme = defTheme;
              hasResolvedTheme = true;
            }
          }
        }
      }

      const io = getIo();
      const result = liveHub.executeCommand({
        workspaceId: targetWs,
        logoTitle: ws?.name ?? 'Cuelia',
        actorName: session.user.name,
        payload: cmd,
        resolvedTheme,
        hasResolvedTheme,
      });

      if (!result.ok) {
        return { ok: false, error: result.error, role: session.user.role };
      }

      if (result.updatedDisplay) {
        io?.to(result.updatedDisplay.socketId).emit('display:assigned', {
          id: result.updatedDisplay.id,
          profile: result.updatedDisplay.profile,
          label: result.updatedDisplay.label,
          workspaceId: result.updatedDisplay.workspaceId,
        });
        io?.to(`workspace:${targetWs}:directors`).emit('live:displays', {
          workspaceId: targetWs,
          displays: result.displays,
        });
      } else {
        if (liveStateRepo) {
          try {
            await liveStateRepo.save(result.state);
          } catch {
            // Keep realtime broadcast uninterrupted even if persistence transiently fails.
          }
        }
        io?.to(`workspace:${targetWs}:directors`).emit('live:state', result.state);
        io?.to(`workspace:${targetWs}:displays`).emit('live:state', result.state);
      }

      return {
        ok: true,
        role: session.user.role,
        state: result.state,
        displays: result.displays,
      };
    },
  };
}

export type LiveCommandService = ReturnType<typeof createLiveCommandService>;
