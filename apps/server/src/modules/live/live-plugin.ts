import { networkInterfaces } from 'node:os';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import QRCode from 'qrcode';
import type { Server } from 'socket.io';
import {
  LAUNCH_LINK_TARGETS,
  buildLaunchLinkPath,
  generateScheduleItemSlides,
  isLaunchLinkTarget,
  translateWorshipText,
  type LaunchLinkEntry,
  type LiveCommandAck,
  type OutputProfile,
  type ServerReadyPayload,
  type SessionInfo,
} from '../../../../../packages/contracts/src/index.js';
import type { AuthService } from '../auth/auth-service.js';
import { createAuthGuards } from '../auth/auth-plugin.js';
import { sanitizeScheduleItem, type LiveHub } from './live-hub.js';
import { liveCommandStatus, type LiveCommandService } from './live-command-service.js';

function parseBaseUrlOverride(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1';
}

function detectLanOrigins(protocol: string, port: string): string[] {
  const interfaces = networkInterfaces();
  const seen = new Set<string>();
  const portSuffix = port ? `:${port}` : '';
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      if (entry.address.startsWith('169.254.')) continue;
      seen.add(`${protocol}://${entry.address}${portSuffix}`);
    }
  }
  return Array.from(seen);
}

function resolveLaunchOrigin(
  request: FastifyRequest,
  rawBaseUrl?: string,
):
  | { baseUrl: string; isLoopbackRequest: boolean; detectedLanUrls: string[] }
  | { error: 'INVALID_BASE_URL' } {
  const forwardedProto = request.headers['x-forwarded-proto'];
  const proto =
    typeof forwardedProto === 'string' && forwardedProto.trim().length > 0
      ? forwardedProto.split(',')[0]!.trim()
      : request.protocol;
  const forwardedHost = request.headers['x-forwarded-host'];
  const rawHost =
    typeof forwardedHost === 'string' && forwardedHost.trim().length > 0
      ? forwardedHost.split(',')[0]!.trim()
      : (request.headers.host ?? '127.0.0.1:3000');

  let requestOrigin = `${proto}://${rawHost}`;
  let requestHostname: string;
  let requestPort: string;
  try {
    const parsedRequest = new URL(requestOrigin);
    requestOrigin = parsedRequest.origin;
    requestHostname = parsedRequest.hostname;
    requestPort = parsedRequest.port;
  } catch {
    requestOrigin = 'http://127.0.0.1:3000';
    requestHostname = '127.0.0.1';
    requestPort = '3000';
  }

  const isLoopbackRequest = isLoopbackHost(requestHostname);
  const detectedLanUrls = detectLanOrigins(proto, requestPort);

  if (typeof rawBaseUrl === 'string' && rawBaseUrl.trim().length > 0) {
    const override = parseBaseUrlOverride(rawBaseUrl);
    if (!override) {
      return { error: 'INVALID_BASE_URL' };
    }
    return { baseUrl: override, isLoopbackRequest, detectedLanUrls };
  }

  const baseUrl =
    isLoopbackRequest && detectedLanUrls.length > 0 ? detectedLanUrls[0]! : requestOrigin;
  return { baseUrl, isLoopbackRequest, detectedLanUrls };
}

async function generateQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: 'svg',
    margin: 1,
    errorCorrectionLevel: 'M',
  });
}

export async function registerLivePlugin(
  app: FastifyInstance,
  authService: AuthService,
  liveHub: LiveHub,
  commands: LiveCommandService,
) {
  const { requireAuth } = createAuthGuards(authService);

  app.post<{ Body: { item?: unknown } }>('/api/v1/live/preview', {
    preHandler: [requireAuth],
  }, async (request, reply) => {
    const item = sanitizeScheduleItem(request.body?.item);
    if (!item) return reply.code(400).send({ error: 'INVALID_LIVE_ITEM' });
    return { slides: generateScheduleItemSlides(item) };
  });

  app.post<{ Body: { text?: unknown; targetLanguage?: unknown } }>('/api/v1/translations/draft', {
    preHandler: [requireAuth],
  }, async (request, reply) => {
    const { text, targetLanguage } = request.body ?? {};
    if (typeof text !== 'string' || text.length > 32000 || (targetLanguage !== 'it' && targetLanguage !== 'en')) {
      return reply.code(400).send({ error: 'INVALID_TRANSLATION_REQUEST' });
    }
    return { text: translateWorshipText(text, targetLanguage as 'it' | 'en'), targetLanguage };
  });

  app.post('/api/v1/live/commands', { preHandler: [requireAuth] }, async (request, reply) => {
    const result = await commands.execute(request.cueliaSession!, request.body);
    return reply.code(result.ok ? 200 : liveCommandStatus(result.error)).send(result);
  });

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

  app.get<{ Querystring: { workspaceId?: string; baseUrl?: string } }>(
    '/api/v1/live/launch-links',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const ownWorkspaceId = request.cueliaSession!.user.workspaceId;
      const requested = request.query.workspaceId?.trim() || ownWorkspaceId;
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
      if (!accessible.includes(requested)) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }
      const origin = resolveLaunchOrigin(request, request.query.baseUrl);
      if ('error' in origin) {
        return reply.code(400).send({ error: origin.error });
      }
      const links: LaunchLinkEntry[] = await Promise.all(
        LAUNCH_LINK_TARGETS.map(async (target) => {
          const path = buildLaunchLinkPath(target, requested);
          const url = `${origin.baseUrl}${path}`;
          const qrSvg = await generateQrSvg(url);
          return { target, path, url, qrSvg };
        }),
      );
      return {
        workspaceId: requested,
        baseUrl: origin.baseUrl,
        isLoopbackRequest: origin.isLoopbackRequest,
        detectedLanUrls: origin.detectedLanUrls,
        links,
      };
    },
  );

  app.get<{ Querystring: { workspaceId?: string; baseUrl?: string; target?: string; format?: string } }>(
    '/api/v1/live/qr',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const ownWorkspaceId = request.cueliaSession!.user.workspaceId;
      const requested = request.query.workspaceId?.trim() || ownWorkspaceId;
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
      if (!accessible.includes(requested)) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }
      const target = request.query.target?.trim() || 'remote';
      if (!isLaunchLinkTarget(target)) {
        return reply.code(400).send({ error: 'INVALID_QR_TARGET' });
      }
      const format = request.query.format?.trim() || 'svg';
      if (format !== 'svg' && format !== 'png' && format !== 'json') {
        return reply.code(400).send({ error: 'INVALID_QR_FORMAT' });
      }
      const origin = resolveLaunchOrigin(request, request.query.baseUrl);
      if ('error' in origin) {
        return reply.code(400).send({ error: origin.error });
      }
      const path = buildLaunchLinkPath(target, requested);
      const url = `${origin.baseUrl}${path}`;
      if (format === 'json') {
        const qrSvg = await generateQrSvg(url);
        return { workspaceId: requested, target, path, url, qrSvg };
      }
      if (format === 'png') {
        const pngBuffer = await QRCode.toBuffer(url, {
          type: 'png',
          margin: 2,
          width: 320,
          errorCorrectionLevel: 'M',
        });
        return reply
          .header('cache-control', 'no-store')
          .type('image/png')
          .send(pngBuffer);
      }
      const qrSvg = await generateQrSvg(url);
      return reply
        .header('cache-control', 'no-store')
        .type('image/svg+xml; charset=utf-8')
        .send(qrSvg);
    },
  );
}

export function attachLiveSocketHandlers(
  io: Server,
  authService: AuthService,
  liveHub: LiveHub,
  commands: LiveCommandService,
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
        ack?.(await commands.execute(session, payload));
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
