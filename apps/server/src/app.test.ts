import { afterEach, describe, expect, it, vi } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import { buildApp } from './app.js';

const apps: Awaited<ReturnType<typeof buildApp>>[] = [];
const sockets: Socket[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  for (const socket of sockets.splice(0)) {
    socket.disconnect();
  }
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

async function createTestApp() {
  const app = await buildApp({
    logger: false,
    databaseUrl: '',
    authSecret: 'test-secret-with-at-least-32-characters-0001',
  });
  apps.push(app);
  return app;
}

describe('Cuelia server scaffold & info', () => {
  it('exposes liveness, readiness and keeps unknown API routes as 404', async () => {
    const app = await createTestApp();
    expect((await app.inject('/health/live')).json()).toEqual({ status: 'ok' });
    expect((await app.inject('/health/ready')).json()).toEqual({
      status: 'ok',
      database: 'memory',
    });
    expect((await app.inject('/api/v1/missing')).statusCode).toBe(404);
  });

  it('reports the release and deployment identity supplied by the runtime', async () => {
    vi.stubEnv('CUELIA_RELEASE', 'v0.1.1');
    vi.stubEnv('CUELIA_DEPLOYMENT', '12345-1');
    const app = await createTestApp();
    expect((await app.inject('/api/v1/info')).json()).toMatchObject({
      name: 'Cuelia',
      stage: 'auth',
      releaseTag: 'v0.1.1',
      deploymentId: '12345-1',
    });
  });
});

describe('Authentication, roles and RBAC', () => {
  it('blocks unauthenticated access to protected routes and disables direct Better Auth sign-up', async () => {
    const app = await createTestApp();

    expect((await app.inject('/api/v1/me')).statusCode).toBe(401);
    expect((await app.inject('/api/v1/users')).statusCode).toBe(401);
    expect((await app.inject('/api/v1/workspaces')).statusCode).toBe(401);

    const signupRes = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-up/email',
      payload: { name: 'Intruder', email: 'intruder@example.com', password: 'password123' },
    });
    expect(signupRes.statusCode).toBe(403);
    expect(signupRes.json()).toMatchObject({ error: 'SIGNUP_DISABLED' });
  });

  it('bootstraps the first admin once, enforces RBAC and protects the last admin', async () => {
    const app = await createTestApp();

    const statusBefore = await app.inject('/api/v1/auth/bootstrap-status');
    expect(statusBefore.json()).toMatchObject({ needsBootstrap: true });

    const bootstrapRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Principale',
        email: 'admin@cuelia.local',
        password: 'password-sicura-123',
        locale: 'it',
        workspaceName: 'Sala Principale',
      },
    });
    expect(bootstrapRes.statusCode).toBe(201);
    const bootstrapBody = bootstrapRes.json() as {
      user: { id: string; role: string; locale: string; workspaceId: string };
      workspace: { id: string; name: string };
      permissions: string[];
      token: string;
    };
    expect(bootstrapBody.user.role).toBe('admin');
    expect(bootstrapBody.workspace.name).toBe('Sala Principale');
    expect(bootstrapBody.permissions).toContain('users:manage');
    expect(bootstrapBody.token).toBeTruthy();

    // Second bootstrap attempt is permanently locked.
    const secondBootstrap = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Secondo Admin',
        email: 'second@cuelia.local',
        password: 'password-sicura-123',
      },
    });
    expect(secondBootstrap.statusCode).toBe(409);

    const adminHeaders = { authorization: `Bearer ${bootstrapBody.token}` };

    // Last admin cannot demote themselves or delete themselves.
    const demoteSelf = await app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${bootstrapBody.user.id}/role`,
      headers: adminHeaders,
      payload: { role: 'operator' },
    });
    expect(demoteSelf.statusCode).toBe(400);
    expect(demoteSelf.json()).toEqual({ error: 'LAST_ADMIN_PROTECTED' });

    const deleteSelf = await app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${bootstrapBody.user.id}`,
      headers: adminHeaders,
    });
    expect(deleteSelf.statusCode).toBe(400);

    // Admin updates their own language preference.
    const prefRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me/preferences',
      headers: adminHeaders,
      payload: { locale: 'en' },
    });
    expect(prefRes.statusCode).toBe(200);
    expect(prefRes.json().user.locale).toBe('en');

    // Admin creates an operator user inside their workspace.
    const createOp = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: adminHeaders,
      payload: {
        name: 'Operatore Regia',
        email: 'operator@cuelia.local',
        password: 'password-operatore',
        role: 'operator',
        locale: 'it',
      },
    });
    expect(createOp.statusCode).toBe(201);
    const createdOp = createOp.json().user as { id: string; role: string; workspaceId: string };
    expect(createdOp.role).toBe('operator');
    expect(createdOp.workspaceId).toBe(bootstrapBody.workspace.id);

    // Operator signs in via Better Auth and receives a bearer token.
    const signInRes = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'operator@cuelia.local', password: 'password-operatore' },
    });
    expect(signInRes.statusCode).toBe(200);
    const opToken = String(signInRes.headers['set-auth-token'] ?? signInRes.json().token);
    expect(opToken).toBeTruthy();

    // Operator can read /api/v1/me but is forbidden from managing users.
    const opMe = await app.inject({
      url: '/api/v1/me',
      headers: { authorization: `Bearer ${opToken}` },
    });
    expect(opMe.statusCode).toBe(200);
    expect(opMe.json().user.role).toBe('operator');

    const opUsers = await app.inject({
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${opToken}` },
    });
    expect(opUsers.statusCode).toBe(403);
  });

  it('isolates independent administrators by default and unlocks sharing only via dual/multi-admin co-signing', async () => {
    const app = await createTestApp();

    // Admin A registers first workspace and configures it + adds an operator.
    const adminARes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin A',
        email: 'admin-a@cuelia.local',
        password: 'password-admin-a',
        workspaceName: 'Spazio A',
      },
    });
    expect(adminARes.statusCode).toBe(201);
    const adminA = adminARes.json() as {
      user: { id: string; workspaceId: string };
      token: string;
    };
    const headersA = { authorization: `Bearer ${adminA.token}` };

    await app.inject({
      method: 'PATCH',
      url: `/api/v1/workspaces/${adminA.user.workspaceId}/config`,
      headers: headersA,
      payload: { sessionNote: 'Configurazione privata di A' },
    });

    const opARes = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: headersA,
      payload: {
        name: 'Operatore A',
        email: 'op-a@cuelia.local',
        password: 'password-op-a',
        role: 'operator',
      },
    });
    const opA = opARes.json().user as { id: string };

    // Admin B creates a brand-new independent administrator from the initial screen.
    const adminBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin B',
        email: 'admin-b@cuelia.local',
        password: 'password-admin-b',
        workspaceName: 'Spazio B',
      },
    });
    expect(adminBRes.statusCode).toBe(201);
    const adminB = adminBRes.json() as {
      user: { id: string; workspaceId: string };
      token: string;
    };
    expect(adminB.user.workspaceId).not.toBe(adminA.user.workspaceId);
    const headersB = { authorization: `Bearer ${adminB.token}` };

    // Admin C creates a 3rd isolated workspace to test 3-admin co-signing.
    const adminCRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin C',
        email: 'admin-c@cuelia.local',
        password: 'password-admin-c',
        workspaceName: 'Spazio C',
      },
    });
    expect(adminCRes.statusCode).toBe(201);

    // STRICT PRIVACY CHECK: Admin B only sees their own workspace and cannot access Admin A's data.
    const wsB = await app.inject({ url: '/api/v1/workspaces', headers: headersB });
    expect(wsB.json().workspaces).toHaveLength(1);
    expect(wsB.json().workspaces[0].id).toBe(adminB.user.workspaceId);

    const forbiddenUsers = await app.inject({
      url: `/api/v1/users?workspaceId=${adminA.user.workspaceId}`,
      headers: headersB,
    });
    expect(forbiddenUsers.statusCode).toBe(403);

    const forbiddenConfig = await app.inject({
      method: 'PATCH',
      url: `/api/v1/workspaces/${adminA.user.workspaceId}/config`,
      headers: headersB,
      payload: { sessionNote: 'Tentativo non autorizzato' },
    });
    expect(forbiddenConfig.statusCode).toBe(403);

    const hiddenDelete = await app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${opA.id}`,
      headers: headersB,
    });
    expect(hiddenDelete.statusCode).toBe(404);

    // CO-SIGN REJECTION CHECK: fails with wrong partner password or non-admin account.
    const badCoSign = await app.inject({
      method: 'POST',
      url: '/api/v1/workspaces/sharing/co-sign',
      headers: headersB,
      payload: {
        currentAdminPassword: 'password-admin-b',
        coSigners: [{ email: 'admin-a@cuelia.local', password: 'wrong-password' }],
      },
    });
    expect(badCoSign.statusCode).toBe(401);

    const nonAdminCoSign = await app.inject({
      method: 'POST',
      url: '/api/v1/workspaces/sharing/co-sign',
      headers: headersB,
      payload: {
        currentAdminPassword: 'password-admin-b',
        coSigners: [{ email: 'op-a@cuelia.local', password: 'password-op-a' }],
      },
    });
    expect(nonAdminCoSign.statusCode).toBe(401);

    // MULTI-ADMIN CO-SIGN SUCCESS: Admin B + Admin A + Admin C verify credentials together.
    const coSignOk = await app.inject({
      method: 'POST',
      url: '/api/v1/workspaces/sharing/co-sign',
      headers: headersB,
      payload: {
        groupName: 'Regia Congiunta',
        currentAdminPassword: 'password-admin-b',
        coSigners: [
          { email: 'admin-a@cuelia.local', password: 'password-admin-a' },
          { email: 'admin-c@cuelia.local', password: 'password-admin-c' },
        ],
      },
    });
    expect(coSignOk.statusCode).toBe(201);
    const shareGroupId = coSignOk.json().group.id as string;
    expect(coSignOk.json().workspaces).toHaveLength(3);

    // Now Admin B can view Workspace A's shared config and users!
    const sharedUsers = await app.inject({
      url: `/api/v1/users?workspaceId=${adminA.user.workspaceId}`,
      headers: headersB,
    });
    expect(sharedUsers.statusCode).toBe(200);
    expect(sharedUsers.json().users.some((u: { email: string }) => u.email === 'op-a@cuelia.local')).toBe(
      true,
    );

    const sharedConfigUpdate = await app.inject({
      method: 'PATCH',
      url: `/api/v1/workspaces/${adminA.user.workspaceId}/config`,
      headers: headersB,
      payload: { sessionNote: 'Sessione condivisa tra A, B e C' },
    });
    expect(sharedConfigUpdate.statusCode).toBe(200);
    expect(sharedConfigUpdate.json().workspace.sessionNote).toBe(
      'Sessione condivisa tra A, B e C',
    );

    // Admin B revokes sharing -> Workspace A becomes strictly private again for Admin B!
    const leaveRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/workspaces/sharing/${shareGroupId}`,
      headers: headersB,
    });
    expect(leaveRes.statusCode).toBe(204);

    const revokedUsers = await app.inject({
      url: `/api/v1/users?workspaceId=${adminA.user.workspaceId}`,
      headers: headersB,
    });
    expect(revokedUsers.statusCode).toBe(403);
  });

  it('enforces Socket.IO authentication, role checks and workspace isolation on live commands', async () => {
    const app = await createTestApp();
    const address = await app.listen({ host: '127.0.0.1', port: 0 });

    const adminARes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin A',
        email: 'admin@cuelia.local',
        password: 'password-sicura-123',
      },
    });
    const adminA = adminARes.json() as { user: { workspaceId: string }; token: string };

    const adminBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin B',
        email: 'admin-b@cuelia.local',
        password: 'password-sicura-456',
      },
    });
    const adminB = adminBRes.json() as { user: { workspaceId: string }; token: string };

    await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${adminA.token}` },
      payload: {
        name: 'Viewer',
        email: 'viewer@cuelia.local',
        password: 'password-viewer-123',
        role: 'viewer',
      },
    });
    const viewerSignIn = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'viewer@cuelia.local', password: 'password-viewer-123' },
    });
    const viewerToken = String(
      viewerSignIn.headers['set-auth-token'] ?? viewerSignIn.json().token,
    );

    // 1. Unauthenticated director socket is rejected at handshake.
    const unauthError = await new Promise<Error>((resolveError) => {
      const socket = createClient(address, {
        transports: ['websocket'],
        auth: { clientType: 'director' },
        reconnection: false,
      });
      sockets.push(socket);
      socket.on('connect_error', resolveError);
    });
    expect(unauthError.message).toBe('UNAUTHORIZED');

    // 2. Unauthenticated display socket connects as viewer, cannot issue live commands.
    const displaySocket = createClient(address, {
      transports: ['websocket'],
      auth: { clientType: 'display' },
      reconnection: false,
    });
    sockets.push(displaySocket);
    const displayReady = await new Promise<{ authenticated: boolean; role: string }>((res) => {
      displaySocket.once('server:ready', res);
    });
    expect(displayReady).toMatchObject({ authenticated: false, role: 'viewer' });

    const displayCmdAck = await new Promise<{ ok: boolean; error?: string }>((res) => {
      displaySocket.emit('live:command', { action: 'next' }, res);
    });
    expect(displayCmdAck).toEqual({ ok: false, error: 'UNAUTHORIZED' });

    // 3. Authenticated viewer cannot issue live:control commands.
    const viewerSocket = createClient(address, {
      transports: ['websocket'],
      auth: { clientType: 'director', token: viewerToken },
      reconnection: false,
    });
    sockets.push(viewerSocket);
    await new Promise((res) => viewerSocket.once('server:ready', res));

    const viewerCmdAck = await new Promise<{ ok: boolean; error?: string }>((res) => {
      viewerSocket.emit('live:command', { action: 'next' }, res);
    });
    expect(viewerCmdAck).toEqual({ ok: false, error: 'FORBIDDEN' });

    // 4. Authenticated Admin B cannot target Admin A's private workspace via Socket.IO.
    const adminBSocket = createClient(address, {
      transports: ['websocket'],
      auth: { clientType: 'director', token: adminB.token },
      reconnection: false,
    });
    sockets.push(adminBSocket);
    const adminBReady = await new Promise<{
      authenticated: boolean;
      role: string;
      workspaceIds: string[];
    }>((res) => {
      adminBSocket.once('server:ready', res);
    });
    expect(adminBReady).toMatchObject({
      authenticated: true,
      role: 'admin',
      workspaceIds: [adminB.user.workspaceId],
    });

    const crossWsAck = await new Promise<{ ok: boolean; error?: string }>((res) => {
      adminBSocket.emit('live:command', { workspaceId: adminA.user.workspaceId }, res);
    });
    expect(crossWsAck).toEqual({ ok: false, error: 'FORBIDDEN_WORKSPACE' });

    const ownWsAck = await new Promise<{ ok: boolean; error?: string; role?: string }>((res) => {
      adminBSocket.emit('live:command', { workspaceId: adminB.user.workspaceId }, res);
    });
    expect(ownWsAck).toEqual({ ok: false, error: 'LIVE_NOT_IMPLEMENTED', role: 'admin' });
  });
});
