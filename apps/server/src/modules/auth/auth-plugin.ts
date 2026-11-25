import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  getRolePermissions,
  hasPermission,
  isLocale,
  isThemeMode,
  isUserRole,
  type Permission,
  type SessionInfo,
} from '../../../../../packages/contracts/src/index.js';
import type { AuthService } from './auth-service.js';
import type { WorkspaceConfigPatch } from './user-repository.js';

declare module 'fastify' {
  interface FastifyRequest {
    cueliaSession?: SessionInfo | null;
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

function buildHeadersFromRequest(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, String(value));
    }
  }
  return headers;
}

function resolveRequestOrigin(request: FastifyRequest): string {
  const forwardedProto = request.headers['x-forwarded-proto'];
  const proto =
    typeof forwardedProto === 'string' && forwardedProto.length > 0
      ? forwardedProto.split(',')[0]!.trim()
      : request.protocol || 'http';
  const forwardedHost = request.headers['x-forwarded-host'];
  const host =
    typeof forwardedHost === 'string' && forwardedHost.length > 0
      ? forwardedHost.split(',')[0]!.trim()
      : request.headers.host || '127.0.0.1:3000';
  return `${proto}://${host}`;
}

function isTrustedCookieMutation(request: FastifyRequest): boolean {
  if (request.headers.authorization?.startsWith('Bearer ')) {
    return true;
  }
  if (!request.headers.cookie) {
    return true;
  }
  const requestedWith = request.headers['x-requested-with'];
  if (requestedWith === 'cuelia') {
    return true;
  }
  const origin = request.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) {
    try {
      const originHost = new URL(origin).host;
      const expectedHost =
        typeof request.headers['x-forwarded-host'] === 'string'
          ? request.headers['x-forwarded-host'].split(',')[0]!.trim()
          : request.headers.host;
      if (expectedHost && originHost === expectedHost) return true;
      if (originHost === 'localhost:5173' || originHost === '127.0.0.1:5173') return true;
    } catch {
      return false;
    }
  }
  return false;
}

function parseName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length < 2 || trimmed.length > 80) return null;
  return trimmed;
}

function parseOptionalWorkspaceName(value: unknown): string | undefined | null {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  if (trimmed.length < 2 || trimmed.length > 80) return null;
  return trimmed;
}

function parseOptionalEmail(value: unknown): string | undefined | null {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  if (normalized.length === 0) return undefined;
  if (normalized.length > 254 || !EMAIL_PATTERN.test(normalized)) return null;
  return normalized;
}

function parseOptionalUsername(value: unknown): string | undefined | null {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase().replace(/^@/, '');
  if (normalized.length === 0) return undefined;
  if (!USERNAME_PATTERN.test(normalized)) return null;
  return normalized;
}

function parseIdentifier(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 254) return null;
  if (trimmed.includes('@')) {
    return EMAIL_PATTERN.test(trimmed) ? trimmed : null;
  }
  const cleanUser = trimmed.replace(/^@/, '');
  return USERNAME_PATTERN.test(cleanUser) ? cleanUser : null;
}

function parsePassword(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.length < 8 || value.length > 128) return null;
  return value;
}

export function createAuthGuards(authService: AuthService) {
  async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      if (!isTrustedCookieMutation(request)) {
        return reply.code(403).send({ error: 'FORBIDDEN_ORIGIN' });
      }
    }
    const session = await authService.getSessionFromHeaders(buildHeadersFromRequest(request));
    if (!session) {
      return reply.code(401).send({ error: 'UNAUTHORIZED' });
    }
    request.cueliaSession = session;
  }

  function requirePermission(permission: Permission) {
    return async function permissionPreHandler(request: FastifyRequest, reply: FastifyReply) {
      await requireAuth(request, reply);
      if (reply.sent) return;
      const session = request.cueliaSession;
      if (!session || !hasPermission(session.user.role, permission)) {
        return reply.code(403).send({ error: 'FORBIDDEN' });
      }
    };
  }

  return { requireAuth, requirePermission };
}

export async function registerAuthPlugin(app: FastifyInstance, authService: AuthService) {
  const { requireAuth, requirePermission } = createAuthGuards(authService);

  // Mount Better Auth handler while closing direct public sign-up endpoints.
  app.route({
    method: ['GET', 'POST'],
    url: '/api/auth/*',
    async handler(request, reply) {
      const pathOnly = request.url.split('?')[0] ?? '';
      if (pathOnly.startsWith('/api/auth/sign-up')) {
        return reply.code(403).send({
          error: 'SIGNUP_DISABLED',
          message: 'Use dedicated workspace admin registration or admin user creation endpoints.',
        });
      }

      const url = new URL(request.url, resolveRequestOrigin(request));
      const headers = buildHeadersFromRequest(request);
      headers.delete('content-length');

      const hasBody =
        request.method !== 'GET' && request.method !== 'HEAD' && request.body !== undefined;
      let serializedBody: string | undefined;
      if (hasBody) {
        serializedBody =
          typeof request.body === 'string' ? request.body : JSON.stringify(request.body);
        if (!headers.has('content-type')) {
          headers.set('content-type', 'application/json');
        }
      }

      const webRequest = new Request(url.toString(), {
        method: request.method,
        headers,
        body: serializedBody,
      });

      const webResponse = await authService.auth.handler(webRequest);

      reply.status(webResponse.status);
      const setCookies =
        typeof webResponse.headers.getSetCookie === 'function'
          ? webResponse.headers.getSetCookie()
          : [];
      for (const cookie of setCookies) {
        reply.header('set-cookie', cookie);
      }
      webResponse.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') return;
        reply.header(key, value);
      });

      const text = await webResponse.text();
      return reply.send(text);
    },
  });

  app.get('/api/v1/auth/bootstrap-status', async () => {
    const userCount = await authService.userRepo.countUsers();
    return {
      needsBootstrap: userCount === 0,
      databaseMode: authService.databaseMode,
    };
  });

  app.post('/api/v1/auth/sign-in', async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const rawIdentifier = body.identifier ?? body.username ?? body.email;
    const identifier = parseIdentifier(rawIdentifier);
    const password = typeof body.password === 'string' ? body.password : '';

    if (!identifier || password.length === 0) {
      return reply.code(400).send({
        error: 'INVALID_INPUT',
        message: 'Valid email or username and password are required.',
      });
    }

    const result = await authService.signInWithIdentifier({ identifier, password });
    if (!result.ok) {
      return reply.code(result.status).send({ error: result.code, message: result.message });
    }

    for (const cookie of result.setCookies) {
      reply.header('set-cookie', cookie);
    }
    if (result.token) {
      reply.header('set-auth-token', result.token);
    }

    return {
      user: result.session.user,
      workspace: result.session.workspace,
      permissions: result.session.permissions,
      token: result.token,
    };
  });

  app.post('/api/v1/auth/bootstrap', async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const name = parseName(body.name);
    const email = parseOptionalEmail(body.email);
    const username = parseOptionalUsername(body.username);
    const password = parsePassword(body.password);
    const locale = isLocale(body.locale) ? body.locale : 'it';
    const workspaceName = parseOptionalWorkspaceName(body.workspaceName);

    if (
      !name ||
      email === null ||
      username === null ||
      (!email && !username) ||
      !password ||
      workspaceName === null
    ) {
      return reply.code(400).send({
        error: 'INVALID_INPUT',
        message:
          'Name (2-80 chars), username (3-32 chars) or valid email, and password (8-128 chars) are required.',
      });
    }

    const result = await authService.bootstrapFirstAdmin({
      name,
      email: email ?? null,
      username: username ?? null,
      password,
      locale,
      workspaceName,
    });
    if (!result.ok) {
      return reply.code(result.status).send({ error: result.code, message: result.message });
    }

    for (const cookie of result.setCookies) {
      reply.header('set-cookie', cookie);
    }
    if (result.token) {
      reply.header('set-auth-token', result.token);
    }

    return reply.code(201).send({
      user: result.session.user,
      workspace: result.session.workspace,
      permissions: result.session.permissions,
      token: result.token,
    });
  });

  // Creates a brand-new administrator in a completely isolated private workspace.
  app.post('/api/v1/auth/register-admin', async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const name = parseName(body.name);
    const email = parseOptionalEmail(body.email);
    const username = parseOptionalUsername(body.username);
    const password = parsePassword(body.password);
    const locale = isLocale(body.locale) ? body.locale : 'it';
    const workspaceName = parseOptionalWorkspaceName(body.workspaceName);

    if (
      !name ||
      email === null ||
      username === null ||
      (!email && !username) ||
      !password ||
      workspaceName === null
    ) {
      return reply.code(400).send({
        error: 'INVALID_INPUT',
        message:
          'Name (2-80 chars), username (3-32 chars) or valid email, and password (8-128 chars) are required.',
      });
    }

    const result = await authService.registerIsolatedAdmin({
      name,
      email: email ?? null,
      username: username ?? null,
      password,
      locale,
      workspaceName,
    });
    if (!result.ok) {
      return reply.code(result.status).send({ error: result.code, message: result.message });
    }

    for (const cookie of result.setCookies) {
      reply.header('set-cookie', cookie);
    }
    if (result.token) {
      reply.header('set-auth-token', result.token);
    }

    return reply.code(201).send({
      user: result.session.user,
      workspace: result.session.workspace,
      permissions: result.session.permissions,
      token: result.token,
    });
  });

  app.get('/api/v1/me', { preHandler: [requireAuth] }, async (request) => {
    return request.cueliaSession!;
  });

  app.patch('/api/v1/me/preferences', { preHandler: [requireAuth] }, async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (!isLocale(body.locale)) {
      return reply.code(400).send({ error: 'INVALID_LOCALE' });
    }
    const updated = await authService.userRepo.updateLocale(
      request.cueliaSession!.user.id,
      body.locale,
    );
    if (!updated) {
      return reply.code(404).send({ error: 'USER_NOT_FOUND' });
    }
    return {
      user: updated,
      workspace: request.cueliaSession!.workspace,
      permissions: getRolePermissions(updated.role),
    };
  });

  app.get('/api/v1/workspaces', { preHandler: [requireAuth] }, async (request) => {
    const ownWorkspaceId = request.cueliaSession!.user.workspaceId;
    const workspaces = await authService.userRepo.listWorkspaceSummaries(ownWorkspaceId);
    return { workspaces };
  });

  app.patch<{ Params: { workspaceId: string } }>(
    '/api/v1/workspaces/:workspaceId/config',
    { preHandler: [requirePermission('users:manage')] },
    async (request, reply) => {
      const ownWorkspaceId = request.cueliaSession!.user.workspaceId;
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
      if (!accessible.includes(request.params.workspaceId)) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }

      const body = (request.body ?? {}) as Record<string, unknown>;
      const patch: WorkspaceConfigPatch = {};

      if (body.name !== undefined) {
        const parsedName = parseName(body.name);
        if (!parsedName) return reply.code(400).send({ error: 'INVALID_INPUT' });
        patch.name = parsedName;
      }
      if (body.defaultTheme !== undefined) {
        if (!isThemeMode(body.defaultTheme)) {
          return reply.code(400).send({ error: 'INVALID_INPUT' });
        }
        patch.defaultTheme = body.defaultTheme;
      }
      if (body.allowRemoteControl !== undefined) {
        if (typeof body.allowRemoteControl !== 'boolean') {
          return reply.code(400).send({ error: 'INVALID_INPUT' });
        }
        patch.allowRemoteControl = body.allowRemoteControl;
      }
      if (body.stageViewEnabled !== undefined) {
        if (typeof body.stageViewEnabled !== 'boolean') {
          return reply.code(400).send({ error: 'INVALID_INPUT' });
        }
        patch.stageViewEnabled = body.stageViewEnabled;
      }
      if (body.sessionNote !== undefined) {
        if (typeof body.sessionNote !== 'string' || body.sessionNote.length > 500) {
          return reply.code(400).send({ error: 'INVALID_INPUT' });
        }
        patch.sessionNote = body.sessionNote.trim();
      }

      const updated = await authService.userRepo.updateWorkspaceConfig(
        request.params.workspaceId,
        patch,
      );
      if (!updated) {
        return reply.code(404).send({ error: 'WORKSPACE_NOT_FOUND' });
      }
      return { workspace: updated };
    },
  );

  app.get(
    '/api/v1/workspaces/sharing',
    { preHandler: [requirePermission('users:manage')] },
    async (request) => {
      const ownWorkspaceId = request.cueliaSession!.user.workspaceId;
      const [groups, workspaces] = await Promise.all([
        authService.userRepo.listShareGroupsForWorkspace(ownWorkspaceId),
        authService.userRepo.listWorkspaceSummaries(ownWorkspaceId),
      ]);
      return { groups, workspaces };
    },
  );

  app.post(
    '/api/v1/workspaces/sharing/co-sign',
    { preHandler: [requirePermission('users:manage')] },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      const currentAdminPassword =
        typeof body.currentAdminPassword === 'string' ? body.currentAdminPassword : '';
      const rawCoSigners = Array.isArray(body.coSigners) ? body.coSigners : [];
      const rawGroupName =
        typeof body.groupName === 'string' && body.groupName.trim().length >= 2
          ? body.groupName.trim().slice(0, 80)
          : 'Condivisione Regia';

      if (
        currentAdminPassword.length === 0 ||
        rawCoSigners.length === 0 ||
        rawCoSigners.length > 10
      ) {
        return reply.code(400).send({
          error: 'INVALID_INPUT',
          message: 'Current admin password and at least one co-signing administrator are required.',
        });
      }

      const parsedCoSigners: Array<{ identifier: string; password: string }> = [];
      for (const entry of rawCoSigners) {
        if (!entry || typeof entry !== 'object') {
          return reply.code(400).send({ error: 'INVALID_INPUT' });
        }
        const record = entry as Record<string, unknown>;
        const identifier = parseIdentifier(record.identifier ?? record.username ?? record.email);
        const password = typeof record.password === 'string' ? record.password : '';
        if (!identifier || password.length === 0) {
          return reply.code(400).send({ error: 'INVALID_INPUT' });
        }
        parsedCoSigners.push({ identifier, password });
      }

      const result = await authService.coSignShareWorkspaces({
        currentAdmin: request.cueliaSession!.user,
        currentAdminPassword,
        coSigners: parsedCoSigners,
        groupName: rawGroupName,
      });

      if (!result.ok) {
        return reply.code(result.status).send({ error: result.code, message: result.message });
      }

      const ownWorkspaceId = request.cueliaSession!.user.workspaceId;
      const [groups, workspaces] = await Promise.all([
        authService.userRepo.listShareGroupsForWorkspace(ownWorkspaceId),
        authService.userRepo.listWorkspaceSummaries(ownWorkspaceId),
      ]);

      return reply.code(201).send({ group: result.group, groups, workspaces });
    },
  );

  app.delete<{ Params: { groupId: string } }>(
    '/api/v1/workspaces/sharing/:groupId',
    { preHandler: [requirePermission('users:manage')] },
    async (request, reply) => {
      const ownWorkspaceId = request.cueliaSession!.user.workspaceId;
      const left = await authService.userRepo.leaveShareGroup(
        request.params.groupId,
        ownWorkspaceId,
      );
      if (!left) {
        return reply.code(404).send({ error: 'SHARE_GROUP_NOT_FOUND' });
      }
      return reply.code(204).send();
    },
  );

  app.get<{ Querystring: { workspaceId?: string } }>(
    '/api/v1/users',
    { preHandler: [requirePermission('users:manage')] },
    async (request, reply) => {
      const ownWorkspaceId = request.cueliaSession!.user.workspaceId;
      const targetWorkspaceId = request.query.workspaceId?.trim() || ownWorkspaceId;
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
      if (!accessible.includes(targetWorkspaceId)) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }
      const users = await authService.userRepo.listUsersByWorkspace(targetWorkspaceId);
      return { workspaceId: targetWorkspaceId, users };
    },
  );

  app.post(
    '/api/v1/users',
    { preHandler: [requirePermission('users:manage')] },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      const ownWorkspaceId = request.cueliaSession!.user.workspaceId;
      const targetWorkspaceId =
        typeof body.workspaceId === 'string' && body.workspaceId.trim().length > 0
          ? body.workspaceId.trim()
          : ownWorkspaceId;

      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
      if (!accessible.includes(targetWorkspaceId)) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }

      const name = parseName(body.name);
      const email = parseOptionalEmail(body.email);
      const username = parseOptionalUsername(body.username);
      const password = parsePassword(body.password);
      const role = isUserRole(body.role) ? body.role : null;
      const locale = isLocale(body.locale) ? body.locale : 'it';

      if (!name || email === null || username === null || (!email && !username) || !password || !role) {
        return reply.code(400).send({
          error: 'INVALID_INPUT',
          message:
            'Name, username (3-32 chars) or valid email, password (8+ chars), and valid role are required.',
        });
      }

      const result = await authService.createUserInWorkspace({
        name,
        email: email ?? null,
        username: username ?? null,
        password,
        role,
        locale,
        workspaceId: targetWorkspaceId,
      });
      if (!result.ok) {
        return reply.code(result.status).send({ error: result.code, message: result.message });
      }
      return reply.code(201).send({ user: result.user });
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/api/v1/users/:id/role',
    { preHandler: [requirePermission('users:manage')] },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      if (!isUserRole(body.role)) {
        return reply.code(400).send({ error: 'INVALID_ROLE' });
      }

      const target = await authService.userRepo.findById(request.params.id);
      if (!target) {
        return reply.code(404).send({ error: 'USER_NOT_FOUND' });
      }

      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(target.workspaceId)) {
        return reply.code(404).send({ error: 'USER_NOT_FOUND' });
      }

      if (target.role === 'admin' && body.role !== 'admin') {
        const adminCount = await authService.userRepo.countAdminsInWorkspace(target.workspaceId);
        if (adminCount <= 1) {
          return reply.code(400).send({ error: 'LAST_ADMIN_PROTECTED' });
        }
      }

      const updated = await authService.userRepo.updateRole(target.id, body.role);
      return { user: updated };
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/v1/users/:id',
    { preHandler: [requirePermission('users:manage')] },
    async (request, reply) => {
      const actorId = request.cueliaSession!.user.id;
      const targetId = request.params.id;
      if (actorId === targetId) {
        return reply.code(400).send({ error: 'CANNOT_DELETE_SELF' });
      }

      const target = await authService.userRepo.findById(targetId);
      if (!target) {
        return reply.code(404).send({ error: 'USER_NOT_FOUND' });
      }

      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(target.workspaceId)) {
        return reply.code(404).send({ error: 'USER_NOT_FOUND' });
      }

      if (target.role === 'admin') {
        const adminCount = await authService.userRepo.countAdminsInWorkspace(target.workspaceId);
        if (adminCount <= 1) {
          return reply.code(400).send({ error: 'LAST_ADMIN_PROTECTED' });
        }
      }

      await authService.userRepo.deleteUser(targetId);
      return reply.code(204).send();
    },
  );
}
