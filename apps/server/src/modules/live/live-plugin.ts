import type { FastifyInstance } from 'fastify';
import type { Server } from 'socket.io';
import {
  hasPermission,
  type LiveCommandAck,
  type LiveCommandPayload,
  type OutputProfile,
  type ServerReadyPayload,
  type SessionInfo,
} from '../../../../../packages/contracts/src/index.js';
import type { AuthService } from '../auth/auth-service.js';
import { createAuthGuards } from '../auth/auth-plugin.js';
import type { ThemeRepository } from '../themes/theme-repository.js';
import type { LiveHub } from './live-hub.js';
import type { LiveStateRepository } from './live-state-repository.js';

export async function registerLivePlugin(
  app: FastifyInstance,
  authService: AuthService,
  liveHub: LiveHub,
) {
  const { requireAuth } = createAuthGuards(authService);

  app.get<{ Querystring: { workspaceId?: string } }>(
    '/api/v1/live/state',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const ownWorkspaceId = request.cueliaSession!.user.workspaceId;
      const requested = request.query.workspaceId?.trim() || ownWorkspaceId;
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
      if (!accessible.includes(requested)) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }
      const workspace = await authService.userRepo.findWorkspaceById(requested);
      const state = liveHub.getState(requested, workspace?.name ?? 'Cuelia');
      const displays = liveHub.listDisplays(requested);
      return { state, displays };
    },
  );
}

export function attachLiveSocketHandlers(
  io: Server,
  authService: AuthService,
  liveHub: LiveHub,
  themeRepo?: ThemeRepository,
  liveStateRepo?: LiveStateRepository,
) {
  io.use(async (socket, next) => {
    const handshakeHeaders = new Headers();
    const rawCookie = socket.handshake.headers.cookie;
    if (typeof rawCookie === 'string' && rawCookie.length > 0) {
      handshakeHeaders.set('cookie', rawCookie);
    }
    const authToken =
      typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : null;
    if (authToken) {
      handshakeHeaders.set('authorization', `Bearer ${authToken}`);
    }

    const session = await authService.getSessionFromHeaders(handshakeHeaders);
    const clientType =
      socket.handshake.auth?.clientType === 'director' ? 'director' : 'display';

    if (clientType === 'director' && !session) {
      next(new Error('UNAUTHORIZED'));
      return;
    }

    const workspaceIds = session
      ? await authService.userRepo.getAccessibleWorkspaceIds(session.user.workspaceId)
      : [];

    // Displays may specify an explicit workspaceId via URL (?workspace=<id>) to bind read-only projection.
    let displayWorkspaceId: string | null = null;
    if (clientType === 'display') {
      const requestedWs =
        typeof socket.handshake.auth?.workspaceId === 'string'
          ? socket.handshake.auth.workspaceId.trim()
          : '';
      if (requestedWs) {
        const ws = await authService.userRepo.findWorkspaceById(requestedWs);
        if (ws) {
          displayWorkspaceId = ws.id;
        }
      } else if (session) {
        displayWorkspaceId = session.user.workspaceId;
      }
    }

    socket.data.session = session;
    socket.data.clientType = clientType;
    socket.data.workspaceIds = workspaceIds;
    socket.data.displayWorkspaceId = displayWorkspaceId;
    next();
  });

  io.on('connection', async (socket) => {
    const session = (socket.data.session ?? null) as SessionInfo | null;
    const clientType = (socket.data.clientType ?? 'display') as 'director' | 'display';
    const workspaceIds = (socket.data.workspaceIds ?? []) as string[];
    const displayWorkspaceId = (socket.data.displayWorkspaceId ?? null) as string | null;
    const role = session?.user.role ?? 'viewer';

    const readyPayload: ServerReadyPayload = {
      protocolVersion: 1,
      authenticated: Boolean(session),
      role,
      workspaceIds,
    };

    if (clientType === 'director' && session) {
      for (const workspaceId of workspaceIds) {
        void socket.join(`workspace:${workspaceId}:directors`);
        const ws = await authService.userRepo.findWorkspaceById(workspaceId);
        socket.emit('live:state', liveHub.getState(workspaceId, ws?.name ?? 'Cuelia'));
        socket.emit('live:displays', {
          workspaceId,
          displays: liveHub.listDisplays(workspaceId),
        });
      }
    } else if (displayWorkspaceId) {
      const rawProfile = socket.handshake.auth?.profile;
      const profile: OutputProfile =
        rawProfile === 'stage'
          ? 'stage'
          : rawProfile === 'obs'
            ? 'obs'
            : rawProfile === 'lyrics'
              ? 'lyrics'
              : 'main';
      const displayLabel =
        typeof socket.handshake.auth?.label === 'string' ? socket.handshake.auth.label : undefined;
      const displayId =
        typeof socket.handshake.auth?.displayId === 'string'
          ? socket.handshake.auth.displayId
          : undefined;

      void socket.join(`workspace:${displayWorkspaceId}:displays`);
      const registered = liveHub.registerDisplay({
        socketId: socket.id,
        displayId,
        profile,
        label: displayLabel,
        workspaceId: displayWorkspaceId,
      });

      const ws = await authService.userRepo.findWorkspaceById(displayWorkspaceId);
      socket.emit('display:assigned', {
        id: registered.id,
        profile: registered.profile,
        label: registered.label,
        workspaceId: registered.workspaceId,
      });
      socket.emit('live:state', liveHub.getState(displayWorkspaceId, ws?.name ?? 'Cuelia'));
      io.to(`workspace:${displayWorkspaceId}:directors`).emit('live:displays', {
        workspaceId: displayWorkspaceId,
        displays: liveHub.listDisplays(displayWorkspaceId),
      });
    } else {
      void socket.join('displays:public');
    }

    socket.emit('server:ready', readyPayload);

    socket.on(
      'live:subscribe',
      async (
        payload: { workspaceId?: string } | unknown,
        ack?: (response: { ok: boolean; state?: unknown; displays?: unknown; error?: string }) => void,
      ) => {
        if (!session) {
          ack?.({ ok: false, error: 'UNAUTHORIZED' });
          return;
        }
        const targetWs =
          payload && typeof payload === 'object' && 'workspaceId' in payload
            ? String((payload as { workspaceId?: unknown }).workspaceId ?? '').trim()
            : session.user.workspaceId;

        const currentAccessible = await authService.userRepo.getAccessibleWorkspaceIds(
          session.user.workspaceId,
        );
        if (!currentAccessible.includes(targetWs)) {
          ack?.({ ok: false, error: 'FORBIDDEN_WORKSPACE' });
          return;
        }
        void socket.join(`workspace:${targetWs}:directors`);
        const ws = await authService.userRepo.findWorkspaceById(targetWs);
        const state = liveHub.getState(targetWs, ws?.name ?? 'Cuelia');
        const displays = liveHub.listDisplays(targetWs);
        ack?.({ ok: true, state, displays });
      },
    );

    socket.on(
      'live:command',
      async (payload: unknown, ack?: (response: LiveCommandAck) => void) => {
        if (!session) {
          ack?.({ ok: false, error: 'UNAUTHORIZED' });
          return;
        }
        if (!hasPermission(session.user.role, 'live:control')) {
          ack?.({ ok: false, error: 'FORBIDDEN' });
          return;
        }
        if (!payload || typeof payload !== 'object') {
          ack?.({ ok: false, error: 'INVALID_COMMAND' });
          return;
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
          ack?.({ ok: false, error: 'FORBIDDEN_WORKSPACE' });
          return;
        }

        const ws = await authService.userRepo.findWorkspaceById(targetWs);
        if (session.user.role === 'remote' && ws && !ws.allowRemoteControl) {
          ack?.({ ok: false, error: 'REMOTE_CONTROL_DISABLED', role: session.user.role });
          return;
        }

        // Resolve theme securely within the target workspace for go_live and set_theme.
        let resolvedTheme = undefined;
        let hasResolvedTheme = false;

        if (themeRepo && cmd.action === 'set_theme') {
          hasResolvedTheme = true;
          if (typeof cmd.themeId === 'string' && cmd.themeId.trim().length > 0) {
            const candidate = await themeRepo.findById(cmd.themeId.trim());
            if (!candidate || candidate.workspaceId !== targetWs) {
              ack?.({ ok: false, error: 'THEME_NOT_FOUND', role: session.user.role });
              return;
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

        const result = liveHub.executeCommand({
          workspaceId: targetWs,
          logoTitle: ws?.name ?? 'Cuelia',
          actorName: session.user.name,
          payload: cmd,
          resolvedTheme,
          hasResolvedTheme,
        });

        if (!result.ok) {
          ack?.({ ok: false, error: result.error, role: session.user.role });
          return;
        }

        if (result.updatedDisplay) {
          io.to(result.updatedDisplay.socketId).emit('display:assigned', {
            id: result.updatedDisplay.id,
            profile: result.updatedDisplay.profile,
            label: result.updatedDisplay.label,
            workspaceId: result.updatedDisplay.workspaceId,
          });
          io.to(`workspace:${targetWs}:directors`).emit('live:displays', {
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
          io.to(`workspace:${targetWs}:directors`).emit('live:state', result.state);
          io.to(`workspace:${targetWs}:displays`).emit('live:state', result.state);
        }

        ack?.({
          ok: true,
          role: session.user.role,
          state: result.state,
          displays: result.displays,
        });
      },
    );

    socket.on('disconnect', () => {
      const removed = liveHub.unregisterDisplay(socket.id);
      if (removed) {
        io.to(`workspace:${removed.workspaceId}:directors`).emit('live:displays', {
          workspaceId: removed.workspaceId,
          displays: liveHub.listDisplays(removed.workspaceId),
        });
      }
    });
  });
}
