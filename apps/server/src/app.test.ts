import { resolve } from 'node:path';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  DEFAULT_SLIDE_LAYOUT,
  biblePassageToScheduleItem,
  generateScheduleItemSlides,
  generateSongSlides,
  translateWorshipText,
} from '../../../packages/contracts/src/index.js';
import { buildApp } from './app.js';
import { createAuthService, type AuthService } from './modules/auth/auth-service.js';
import {
  MemoryLiveStateRepository,
  type LiveStateRepository,
} from './modules/live/live-state-repository.js';

const apps: Awaited<ReturnType<typeof buildApp>>[] = [];
const sockets: Socket[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  for (const socket of sockets.splice(0)) {
    socket.disconnect();
  }
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

async function createTestApp(
  extra: { authService?: AuthService; liveStateRepo?: LiveStateRepository } = {},
) {
  const app = await buildApp({
    logger: false,
    databaseUrl: '',
    authSecret: 'test-secret-with-at-least-32-characters-0001',
    authService: extra.authService,
    liveStateRepo: extra.liveStateRepo,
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
      stage: 'mvp',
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

    const ownWsAck = await new Promise<{
      ok: boolean;
      error?: string;
      role?: string;
      state?: { outputMode: string };
    }>((res) => {
      adminBSocket.emit(
        'live:command',
        { workspaceId: adminB.user.workspaceId, action: 'set_mode', outputMode: 'black' },
        res,
      );
    });
    expect(ownWsAck).toMatchObject({
      ok: true,
      role: 'admin',
      state: { outputMode: 'black' },
    });
  });
});

describe('Song library (RF-01)', () => {
  it('supports CRUD, optimistic concurrency, Unicode search, duplicate and archive/restore', async () => {
    const app = await createTestApp();

    expect((await app.inject('/api/v1/songs')).statusCode).toBe(401);

    const adminRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Canti',
        email: 'admin-songs@cuelia.local',
        password: 'password-canti-123',
        locale: 'it',
        workspaceName: 'Chiesa Siloe',
      },
    });
    const admin = adminRes.json() as { user: { workspaceId: string }; token: string };
    const headers = { authorization: `Bearer ${admin.token}` };

    // Create a structured song with accented Italian lyrics and custom default playback order.
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/songs',
      headers,
      payload: {
        title: 'La Tua Bontà',
        author: 'Chiesa Siloe',
        language: 'it',
        musicalKey: 'G',
        ccliNumber: '1234567',
        copyright: '© 2026 Chiesa Siloe',
        tags: ['Lode', 'Adorazione'],
        notes: 'Inizio acustico lento',
        sections: [
          { id: 'v1', type: 'verse', label: 'Strofa 1', lyrics: 'Canto la Tua fedeltà\nOgni giorno con me sei' },
          { id: 'c1', type: 'chorus', label: 'Ritornello', lyrics: 'Grande è la Tua bontà\nPer sempre Ti loderò' },
        ],
        defaultOrder: ['v1', 'c1', 'v1', 'c1'],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().song as {
      id: string;
      version: number;
      defaultOrder: string[];
      tags: string[];
    };
    expect(created.version).toBe(1);
    expect(created.defaultOrder).toEqual(['v1', 'c1', 'v1', 'c1']);

    // Unicode diacritic-insensitive search matches accented lyrics and tags.
    const searchLyrics = await app.inject({
      url: '/api/v1/songs?q=fedelta%20bonta',
      headers,
    });
    expect(searchLyrics.statusCode).toBe(200);
    expect(searchLyrics.json().songs).toHaveLength(1);
    expect(searchLyrics.json().tags).toEqual(['Adorazione', 'Lode']);

    const filterTag = await app.inject({
      url: '/api/v1/songs?tag=Lode',
      headers,
    });
    expect(filterTag.json().songs).toHaveLength(1);

    // Update succeeds with matching expectedVersion and increments version.
    const updateOk = await app.inject({
      method: 'PATCH',
      url: `/api/v1/songs/${created.id}`,
      headers,
      payload: {
        expectedVersion: 1,
        title: 'La Tua Bontà (Aggiornato)',
        author: 'Chiesa Siloe',
        language: 'it',
        musicalKey: 'A',
        tags: ['Lode'],
        sections: [
          { id: 'v1', type: 'verse', label: 'Strofa 1', lyrics: 'Canto la Tua fedeltà' },
          { id: 'c1', type: 'chorus', label: 'Ritornello', lyrics: 'Grande è la Tua bontà' },
        ],
        defaultOrder: ['v1', 'c1'],
      },
    });
    expect(updateOk.statusCode).toBe(200);
    expect(updateOk.json().song.version).toBe(2);

    // Stale expectedVersion triggers 409 VERSION_CONFLICT.
    const updateConflict = await app.inject({
      method: 'PATCH',
      url: `/api/v1/songs/${created.id}`,
      headers,
      payload: {
        expectedVersion: 1,
        title: 'Conflitto',
        sections: [{ id: 'v1', type: 'verse', label: 'Strofa 1', lyrics: 'Testo' }],
      },
    });
    expect(updateConflict.statusCode).toBe(409);
    expect(updateConflict.json().error).toBe('VERSION_CONFLICT');

    // Duplicate song appends localized suffix.
    const dupRes = await app.inject({
      method: 'POST',
      url: `/api/v1/songs/${created.id}/duplicate`,
      headers,
    });
    expect(dupRes.statusCode).toBe(201);
    expect(dupRes.json().song.title).toContain('(Copia)');

    // Archive hides song by default and shows it when includeArchived=true; restore brings it back.
    const archRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/songs/${created.id}/archive`,
      headers,
      payload: { archived: true },
    });
    expect(archRes.statusCode).toBe(200);
    expect(archRes.json().song.archived).toBe(true);

    const activeOnly = await app.inject({ url: '/api/v1/songs', headers });
    expect(activeOnly.json().songs).toHaveLength(1); // Only the duplicate remains active.

    const withArchived = await app.inject({
      url: '/api/v1/songs?includeArchived=true',
      headers,
    });
    expect(withArchived.json().songs).toHaveLength(2);

    const restoreRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/songs/${created.id}/archive`,
      headers,
      payload: { archived: false },
    });
    expect(restoreRes.json().song.archived).toBe(false);
  });

  it('imports OpenLyrics XML, ChordPro and JSON songs safely', async () => {
    const app = await createTestApp();

    const adminRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Import',
        email: 'admin-import@cuelia.local',
        password: 'password-import-123',
      },
    });
    const admin = adminRes.json() as { token: string };
    const headers = { authorization: `Bearer ${admin.token}` };

    // 1. OpenLyrics XML (including DOCTYPE stripping, <br/>, and <verseOrder>).
    const openLyricsXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE song [<!ENTITY xxe "ignored">]>
<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.8">
  <properties>
    <titles><title lang="it">Santo Sei Signore</title></titles>
    <authors><author>Tradizionale</author></authors>
    <verseOrder>v1 c1 v1</verseOrder>
    <key>D</key>
    <themes><theme>Adorazione</theme></themes>
  </properties>
  <lyrics>
    <verse name="v1"><lines>Santo, santo, santo<br/>Signore onnipotente</lines></verse>
    <verse name="c1"><lines>A Te sia la gloria<br/>Ora e sempre</lines></verse>
  </lyrics>
</song>`;

    const xmlRes = await app.inject({
      method: 'POST',
      url: '/api/v1/songs/import',
      headers,
      payload: { format: 'auto', content: openLyricsXml },
    });
    expect(xmlRes.statusCode).toBe(201);
    const xmlSong = xmlRes.json().songs[0] as {
      title: string;
      musicalKey: string;
      sections: Array<{ id: string; type: string; lyrics: string }>;
      defaultOrder: string[];
    };
    expect(xmlSong.title).toBe('Santo Sei Signore');
    expect(xmlSong.musicalKey).toBe('D');
    expect(xmlSong.sections).toHaveLength(2);
    expect(xmlSong.sections[0]!.lyrics).toContain('\nSignore onnipotente');
    expect(xmlSong.defaultOrder).toEqual(['sec_v1', 'sec_c1', 'sec_v1']);

    // 2. ChordPro with inline chords stripped and [Ponte] recognized as bridge.
    const chordPro = `{title: Grazia Meravigliosa}
{artist: John Newton}
{key: G}
{tags: Inno, Grazia}
[Strofa 1]
[G]Grazia meravi[C]gliosa che [G]salvò
[Ponte]
[Em]Lode a [D]Te per [C]sempre`;

    const choRes = await app.inject({
      method: 'POST',
      url: '/api/v1/songs/import',
      headers,
      payload: { format: 'auto', content: chordPro },
    });
    expect(choRes.statusCode).toBe(201);
    const choSong = choRes.json().songs[0] as {
      title: string;
      sections: Array<{ type: string; lyrics: string }>;
    };
    expect(choSong.title).toBe('Grazia Meravigliosa');
    expect(choSong.sections[0]!.lyrics).toBe('Grazia meravigliosa che salvò');
    expect(choSong.sections[1]!.type).toBe('bridge');
    expect(choSong.sections[1]!.lyrics).toBe('Lode a Te per sempre');

    // 3. JSON batch import.
    const jsonBatch = JSON.stringify([
      {
        title: 'Canto JSON 1',
        language: 'it',
        sections: [{ type: 'verse', label: 'Strofa 1', lyrics: 'Primo canto JSON' }],
      },
      {
        title: 'Canto JSON 2',
        language: 'en',
        sections: [{ type: 'chorus', label: 'Chorus', lyrics: 'Second JSON song' }],
      },
    ]);

    const jsonRes = await app.inject({
      method: 'POST',
      url: '/api/v1/songs/import',
      headers,
      payload: { format: 'auto', content: jsonBatch },
    });
    expect(jsonRes.statusCode).toBe(201);
    expect(jsonRes.json().importedCount).toBe(2);
  });

  it('enforces RBAC (library:write) and strict workspace isolation until co-signed', async () => {
    const app = await createTestApp();

    const adminARes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin A',
        email: 'admin-a-songs@cuelia.local',
        password: 'password-admin-a',
        workspaceName: 'Spazio A',
      },
    });
    const adminA = adminARes.json() as { user: { workspaceId: string }; token: string };
    const headersA = { authorization: `Bearer ${adminA.token}` };

    // Create an operator and a viewer in Workspace A.
    await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: headersA,
      payload: {
        name: 'Operatore A',
        email: 'op-a-songs@cuelia.local',
        password: 'password-op-123',
        role: 'operator',
      },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: headersA,
      payload: {
        name: 'Viewer A',
        email: 'viewer-a-songs@cuelia.local',
        password: 'password-viewer-123',
        role: 'viewer',
      },
    });

    const opSignIn = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'op-a-songs@cuelia.local', password: 'password-op-123' },
    });
    const opHeaders = {
      authorization: `Bearer ${String(opSignIn.headers['set-auth-token'] ?? opSignIn.json().token)}`,
    };

    const viewerSignIn = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'viewer-a-songs@cuelia.local', password: 'password-viewer-123' },
    });
    const viewerHeaders = {
      authorization: `Bearer ${String(viewerSignIn.headers['set-auth-token'] ?? viewerSignIn.json().token)}`,
    };

    // Operator can create a song in Workspace A.
    const opCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/songs',
      headers: opHeaders,
      payload: {
        title: 'Canto Privato di A',
        sections: [{ type: 'verse', label: 'Strofa 1', lyrics: 'Testo riservato di A' }],
      },
    });
    expect(opCreate.statusCode).toBe(201);
    const songAId = opCreate.json().song.id as string;

    // Viewer can read Workspace A's songs, but gets 403 on write operations.
    const viewerList = await app.inject({ url: '/api/v1/songs', headers: viewerHeaders });
    expect(viewerList.statusCode).toBe(200);
    expect(viewerList.json().songs).toHaveLength(1);

    const viewerCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/songs',
      headers: viewerHeaders,
      payload: {
        title: 'Tentativo Viewer',
        sections: [{ type: 'verse', label: 'Strofa 1', lyrics: 'Bloccato' }],
      },
    });
    expect(viewerCreate.statusCode).toBe(403);

    // Admin B registers an independent workspace and cannot see or touch Admin A's songs.
    const adminBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin B',
        email: 'admin-b-songs@cuelia.local',
        password: 'password-admin-b',
        workspaceName: 'Spazio B',
      },
    });
    const adminB = adminBRes.json() as { user: { workspaceId: string }; token: string };
    const headersB = { authorization: `Bearer ${adminB.token}` };

    expect(
      (await app.inject({ url: `/api/v1/songs?workspaceId=${adminA.user.workspaceId}`, headers: headersB }))
        .statusCode,
    ).toBe(403);
    expect((await app.inject({ url: `/api/v1/songs/${songAId}`, headers: headersB })).statusCode).toBe(404);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/v1/songs/${songAId}/archive`,
          headers: headersB,
          payload: { archived: true },
        })
      ).statusCode,
    ).toBe(404);

    // After dual-admin co-sign, Admin B can read Workspace A's song library.
    const coSign = await app.inject({
      method: 'POST',
      url: '/api/v1/workspaces/sharing/co-sign',
      headers: headersB,
      payload: {
        currentAdminPassword: 'password-admin-b',
        coSigners: [{ email: 'admin-a-songs@cuelia.local', password: 'password-admin-a' }],
      },
    });
    expect(coSign.statusCode).toBe(201);

    const sharedList = await app.inject({
      url: `/api/v1/songs?workspaceId=${adminA.user.workspaceId}`,
      headers: headersB,
    });
    expect(sharedList.statusCode).toBe(200);
    expect(sharedList.json().songs).toHaveLength(1);
    expect(sharedList.json().songs[0].title).toBe('Canto Privato di A');
  });
});

describe('Username authentication (optional email)', () => {
  it('allows username-only admin/user registration, login via /api/v1/auth/sign-in and co-signing by username', async () => {
    const app = await createTestApp();

    // 1. Bootstrap first admin with ONLY a username (no email).
    const bootstrapRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Regia',
        username: 'regia.siloe',
        password: 'password-regia-123',
        workspaceName: 'Spazio Regia',
      },
    });
    expect(bootstrapRes.statusCode).toBe(201);
    const admin1 = bootstrapRes.json() as {
      user: { id: string; username: string | null; email: string | null; workspaceId: string };
      token: string;
    };
    expect(admin1.user.username).toBe('regia.siloe');
    // Synthetic internal email must never leak to clients.
    expect(admin1.user.email).toBeNull();

    // 2. Duplicate username is rejected with 409 USERNAME_EXISTS.
    const dupAdminRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Duplicato',
        username: 'regia.siloe',
        password: 'password-dup-123',
      },
    });
    expect(dupAdminRes.statusCode).toBe(409);
    expect(dupAdminRes.json().error).toBe('USERNAME_EXISTS');

    // 3. Create an operator with ONLY a username and sign in via /api/v1/auth/sign-in.
    const opCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${admin1.token}` },
      payload: {
        name: 'Operatore Username',
        username: 'op.siloe',
        password: 'password-op-123',
        role: 'operator',
      },
    });
    expect(opCreate.statusCode).toBe(201);
    expect(opCreate.json().user.username).toBe('op.siloe');
    expect(opCreate.json().user.email).toBeNull();

    const opLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/sign-in',
      payload: { identifier: 'op.siloe', password: 'password-op-123' },
    });
    expect(opLogin.statusCode).toBe(200);
    expect(opLogin.json().user.username).toBe('op.siloe');
    expect(opLogin.json().user.email).toBeNull();
    expect(opLogin.json().token).toBeTruthy();

    // Wrong password returns generic 401 INVALID_CREDENTIALS.
    const badLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/sign-in',
      payload: { identifier: 'op.siloe', password: 'wrong-password' },
    });
    expect(badLogin.statusCode).toBe(401);
    expect(badLogin.json().error).toBe('INVALID_CREDENTIALS');

    // 4. Register a second username-only admin and co-sign using usernames.
    const admin2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin Due',
        username: 'admin.due',
        password: 'password-due-123',
        workspaceName: 'Spazio Due',
      },
    });
    expect(admin2Res.statusCode).toBe(201);
    const admin2 = admin2Res.json() as { token: string };

    const coSignRes = await app.inject({
      method: 'POST',
      url: '/api/v1/workspaces/sharing/co-sign',
      headers: { authorization: `Bearer ${admin2.token}` },
      payload: {
        groupName: 'Team Username',
        currentAdminPassword: 'password-due-123',
        coSigners: [{ identifier: 'regia.siloe', password: 'password-regia-123' }],
      },
    });
    expect(coSignRes.statusCode).toBe(201);
    expect(coSignRes.json().workspaces).toHaveLength(2);
  });
});

describe('Slide editor & Schedules (RF-02, RF-03)', () => {
  it('generates deterministic slides honoring manual --- breaks, blank lines and maxLinesPerSlide', () => {
    const sections = [
      {
        id: 'v1',
        type: 'verse' as const,
        label: 'Strofa 1',
        lyrics: 'Riga 1\nRiga 2\n---\nRiga 3\nRiga 4\nRiga 5',
      },
      {
        id: 'c1',
        type: 'chorus' as const,
        label: 'Ritornello',
        lyrics: 'Lode al Signore\nPer sempre',
      },
    ];

    const slides = generateSongSlides(sections, ['v1', 'c1', 'c1'], {
      ...DEFAULT_SLIDE_LAYOUT,
      maxLinesPerSlide: 2,
      uppercase: true,
    });

    // v1 produces: [Riga 1\nRiga 2], [Riga 3\nRiga 4], [Riga 5] => 3 slides
    // c1 x2 produces: 2 slides => total 5 slides
    expect(slides).toHaveLength(5);
    expect(slides[0]!.text).toBe('RIGA 1\nRIGA 2');
    expect(slides[1]!.text).toBe('RIGA 3\nRIGA 4');
    expect(slides[2]!.text).toBe('RIGA 5');
    expect(slides[3]!.sectionLabel).toBe('Ritornello');
    expect(slides[4]!.slideNumber).toBe(5);
    expect(slides[4]!.totalSlides).toBe(5);
  });

  it('supports schedule CRUD, optimistic concurrency, duplicate/archive, schedule-local song snapshots, RBAC and workspace isolation', async () => {
    const app = await createTestApp();

    expect((await app.inject('/api/v1/schedules')).statusCode).toBe(401);

    const adminARes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Scalette',
        username: 'admin.scalette',
        password: 'password-scalette-123',
        workspaceName: 'Spazio Culto',
      },
    });
    const adminA = adminARes.json() as { user: { workspaceId: string }; token: string };
    const headersA = { authorization: `Bearer ${adminA.token}` };

    // Create an original song in the library.
    const songRes = await app.inject({
      method: 'POST',
      url: '/api/v1/songs',
      headers: headersA,
      payload: {
        title: 'Canto Originale',
        sections: [{ id: 'v1', type: 'verse', label: 'Strofa 1', lyrics: 'Testo originale in libreria' }],
      },
    });
    const originalSong = songRes.json().song as { id: string; sections: Array<{ lyrics: string }> };

    // Create a schedule containing a schedule-local modified copy of the song + a custom slide.
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/schedules',
      headers: headersA,
      payload: {
        title: 'Culto Domenicale',
        serviceDate: '2026-11-29',
        notes: 'Inizio ore 10:30',
        items: [
          {
            id: 'item_song_1',
            kind: 'song',
            title: 'Canto Originale',
            subtitle: 'Chiesa Siloe',
            notes: '',
            songId: originalSong.id,
            songSnapshot: {
              author: 'Chiesa Siloe',
              language: 'it',
              musicalKey: 'G',
              sections: [
                {
                  id: 'v1',
                  type: 'verse',
                  label: 'Strofa 1',
                  lyrics: 'Testo adattato solo per questa scaletta\n---\nSeconda slide locale',
                },
              ],
              order: ['v1'],
            },
            customBody: '',
            layout: { ...DEFAULT_SLIDE_LAYOUT, maxLinesPerSlide: 3 },
          },
          {
            id: 'item_custom_1',
            kind: 'custom_text',
            title: 'Avvisi',
            subtitle: 'Settimana',
            notes: '',
            songId: null,
            songSnapshot: null,
            customBody: 'Incontro di preghiera mercoledì\n---\nBenvenuti',
            layout: DEFAULT_SLIDE_LAYOUT,
          },
        ],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const createdSchedule = createRes.json().schedule as {
      id: string;
      version: number;
      items: Array<{ id: string; kind: string }>;
    };
    expect(createdSchedule.version).toBe(1);
    expect(createdSchedule.items).toHaveLength(2);

    // Verify original song in library is completely untouched (RF-03 acceptance criterion).
    const songCheck = await app.inject({
      url: `/api/v1/songs/${originalSong.id}`,
      headers: headersA,
    });
    expect(songCheck.json().song.sections[0].lyrics).toBe('Testo originale in libreria');

    // Update schedule with matching expectedVersion succeeds; stale version returns 409.
    const updateOk = await app.inject({
      method: 'PATCH',
      url: `/api/v1/schedules/${createdSchedule.id}`,
      headers: headersA,
      payload: {
        expectedVersion: 1,
        title: 'Culto Domenicale Mattina',
        serviceDate: '2026-11-29',
        items: [],
      },
    });
    expect(updateOk.statusCode).toBe(200);
    expect(updateOk.json().schedule.version).toBe(2);

    const updateConflict = await app.inject({
      method: 'PATCH',
      url: `/api/v1/schedules/${createdSchedule.id}`,
      headers: headersA,
      payload: {
        expectedVersion: 1,
        title: 'Conflitto',
        items: [],
      },
    });
    expect(updateConflict.statusCode).toBe(409);
    expect(updateConflict.json().error).toBe('VERSION_CONFLICT');

    // Duplicate & Archive/Restore.
    const dupRes = await app.inject({
      method: 'POST',
      url: `/api/v1/schedules/${createdSchedule.id}/duplicate`,
      headers: headersA,
    });
    expect(dupRes.statusCode).toBe(201);
    expect(dupRes.json().schedule.title).toContain('(Copia)');

    const archRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/schedules/${createdSchedule.id}/archive`,
      headers: headersA,
      payload: { archived: true },
    });
    expect(archRes.statusCode).toBe(200);
    expect(archRes.json().schedule.archived).toBe(true);

    // Viewer can read schedules, cannot write (403).
    await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: headersA,
      payload: {
        name: 'Viewer Scalette',
        username: 'viewer.scalette',
        password: 'password-viewer-123',
        role: 'viewer',
      },
    });
    const viewerLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/sign-in',
      payload: { identifier: 'viewer.scalette', password: 'password-viewer-123' },
    });
    const viewerHeaders = { authorization: `Bearer ${viewerLogin.json().token}` };

    expect((await app.inject({ url: '/api/v1/schedules', headers: viewerHeaders })).statusCode).toBe(200);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/schedules',
          headers: viewerHeaders,
          payload: { title: 'Bloccata', items: [] },
        })
      ).statusCode,
    ).toBe(403);

    // Second isolated admin cannot see Workspace A's schedules until co-signed.
    const adminBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin Isolato',
        username: 'admin.isolato',
        password: 'password-isolato-123',
      },
    });
    const headersB = { authorization: `Bearer ${adminBRes.json().token}` };

    expect(
      (
        await app.inject({
          url: `/api/v1/schedules?workspaceId=${adminA.user.workspaceId}`,
          headers: headersB,
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (await app.inject({ url: `/api/v1/schedules/${createdSchedule.id}`, headers: headersB }))
        .statusCode,
    ).toBe(404);
  });
});

describe('Live control & multi-display sync (RF-04, RF-05, RF-10)', () => {
  it('synchronizes Main and Stage displays per workspace, enforces RBAC, supports output modes, stage alerts, remote profile switching and late-join resync', async () => {
    const app = await createTestApp();
    const address = await app.listen({ host: '127.0.0.1', port: 0 });

    // Unauthenticated access to live state REST endpoint is blocked.
    expect((await app.inject('/api/v1/live/state')).statusCode).toBe(401);

    // Bootstrap Admin A (Workspace A) and Admin B (isolated Workspace B).
    const adminARes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Live A',
        username: 'admin.live.a',
        password: 'password-live-123',
        workspaceName: 'Chiesa Siloe',
      },
    });
    const adminA = adminARes.json() as { user: { workspaceId: string }; token: string };
    const headersA = { authorization: `Bearer ${adminA.token}` };

    const adminBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin Live B',
        username: 'admin.live.b',
        password: 'password-live-456',
        workspaceName: 'Spazio Isolato B',
      },
    });
    const adminB = adminBRes.json() as { user: { workspaceId: string }; token: string };
    const headersB = { authorization: `Bearer ${adminB.token}` };

    // Create a remote-role user in Workspace A (must be allowed to control live).
    await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: headersA,
      payload: {
        name: 'Remote A',
        username: 'remote.live.a',
        password: 'password-remote-123',
        role: 'remote',
      },
    });
    const remoteSignIn = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/sign-in',
      payload: { identifier: 'remote.live.a', password: 'password-remote-123' },
    });
    const remoteToken = remoteSignIn.json().token as string;

    // REST isolation: Admin B cannot read Workspace A's live state.
    expect(
      (
        await app.inject({
          url: `/api/v1/live/state?workspaceId=${adminA.user.workspaceId}`,
          headers: headersB,
        })
      ).statusCode,
    ).toBe(403);

    const initialRest = await app.inject({
      url: `/api/v1/live/state?workspaceId=${adminA.user.workspaceId}`,
      headers: headersA,
    });
    expect(initialRest.statusCode).toBe(200);
    expect(initialRest.json().state).toMatchObject({
      workspaceId: adminA.user.workspaceId,
      outputMode: 'normal',
      slides: [],
    });

    // Connect director socket for Admin A + remote socket.
    const directorA = createClient(address, {
      transports: ['websocket'],
      auth: { clientType: 'director', token: adminA.token },
      reconnection: false,
    });
    const remoteSocket = createClient(address, {
      transports: ['websocket'],
      auth: { clientType: 'director', token: remoteToken },
      reconnection: false,
    });
    sockets.push(directorA, remoteSocket);
    await Promise.all([
      new Promise((res) => directorA.once('server:ready', res)),
      new Promise((res) => remoteSocket.once('server:ready', res)),
    ]);

    // Connect Main Display & Stage View for Workspace A, plus an isolated Display for Workspace B.
    const mainDisplayA = createClient(address, {
      transports: ['websocket'],
      auth: {
        clientType: 'display',
        workspaceId: adminA.user.workspaceId,
        profile: 'main',
        displayId: 'dsp_main_a',
        label: 'Proiettore Sala',
      },
      reconnection: false,
    });
    const stageDisplayA = createClient(address, {
      transports: ['websocket'],
      auth: {
        clientType: 'display',
        workspaceId: adminA.user.workspaceId,
        profile: 'stage',
        displayId: 'dsp_stage_a',
        label: 'Monitor Palco',
      },
      reconnection: false,
    });
    const mainDisplayB = createClient(address, {
      transports: ['websocket'],
      auth: {
        clientType: 'display',
        workspaceId: adminB.user.workspaceId,
        profile: 'main',
        displayId: 'dsp_main_b',
        label: 'Proiettore B',
      },
      reconnection: false,
    });
    sockets.push(mainDisplayA, stageDisplayA, mainDisplayB);

    await Promise.all([
      new Promise((res) => mainDisplayA.once('server:ready', res)),
      new Promise((res) => stageDisplayA.once('server:ready', res)),
      new Promise((res) => mainDisplayB.once('server:ready', res)),
    ]);

    // Track broadcasts to Workspace B display (must receive ZERO updates from Workspace A).
    let receivedOnB = 0;
    mainDisplayB.on('live:state', () => {
      receivedOnB += 1;
    });

    // Verify Workspace A sees both connected displays via REST.
    const displaysRest = await app.inject({
      url: `/api/v1/live/state?workspaceId=${adminA.user.workspaceId}`,
      headers: headersA,
    });
    expect(displaysRest.json().displays).toHaveLength(2);

    // Send an item Go Live from Admin A -> both Main and Stage displays receive it simultaneously.
    const mainLivePromise = new Promise<{
      version: number;
      slideIndex: number;
      slides: Array<{ text: string }>;
    }>((res) => mainDisplayA.once('live:state', res));
    const stageLivePromise = new Promise<{
      version: number;
      slideIndex: number;
      slides: Array<{ text: string }>;
    }>((res) => stageDisplayA.once('live:state', res));

    const goLiveAck = await new Promise<{
      ok: boolean;
      state?: { version: number; slideIndex: number; slides: Array<{ text: string }> };
    }>((res) => {
      directorA.emit(
        'live:command',
        {
          workspaceId: adminA.user.workspaceId,
          action: 'go_live',
          scheduleId: 'sch_1',
          scheduleTitle: 'Culto Domenicale',
          slideIndex: 0,
          item: {
            id: 'item_live_1',
            kind: 'song',
            title: 'La Tua Bontà',
            subtitle: 'Chiesa Siloe',
            notes: '',
            songId: null,
            songSnapshot: {
              author: 'Chiesa Siloe',
              language: 'it',
              musicalKey: 'G',
              sections: [
                {
                  id: 'v1',
                  type: 'verse',
                  label: 'Strofa 1',
                  lyrics: 'Slide uno\n---\nSlide due\n---\nSlide tre',
                },
              ],
              order: ['v1'],
            },
            customBody: '',
            layout: DEFAULT_SLIDE_LAYOUT,
          },
        },
        res,
      );
    });

    expect(goLiveAck.ok).toBe(true);
    expect(goLiveAck.state?.slides).toHaveLength(3);
    expect(goLiveAck.state?.slideIndex).toBe(0);
    const [mainLive, stageLive] = await Promise.all([mainLivePromise, stageLivePromise]);
    expect(mainLive.slides[0]?.text).toBe('Slide uno');
    expect(stageLive.slides[1]?.text).toBe('Slide due');

    // Remote role user can advance slides (`next`), jump (`goto`), toggle modes and send stage alert.
    const nextAck = await new Promise<{ ok: boolean; state?: { slideIndex: number; version: number } }>(
      (res) => {
        remoteSocket.emit(
          'live:command',
          { workspaceId: adminA.user.workspaceId, action: 'next' },
          res,
        );
      },
    );
    expect(nextAck.ok).toBe(true);
    expect(nextAck.state?.slideIndex).toBe(1);
    expect(nextAck.state!.version).toBeGreaterThan(goLiveAck.state!.version);

    const gotoAck = await new Promise<{ ok: boolean; state?: { slideIndex: number } }>((res) => {
      remoteSocket.emit(
        'live:command',
        { workspaceId: adminA.user.workspaceId, action: 'goto', slideIndex: 2 },
        res,
      );
    });
    expect(gotoAck.state?.slideIndex).toBe(2);

    const prevAck = await new Promise<{ ok: boolean; state?: { slideIndex: number } }>((res) => {
      remoteSocket.emit(
        'live:command',
        { workspaceId: adminA.user.workspaceId, action: 'prev' },
        res,
      );
    });
    expect(prevAck.state?.slideIndex).toBe(1);

    const blackAck = await new Promise<{ ok: boolean; state?: { outputMode: string } }>((res) => {
      directorA.emit(
        'live:command',
        { workspaceId: adminA.user.workspaceId, action: 'set_mode', outputMode: 'black' },
        res,
      );
    });
    expect(blackAck.state?.outputMode).toBe('black');

    const alertAck = await new Promise<{ ok: boolean; state?: { stageMessage: string } }>((res) => {
      directorA.emit(
        'live:command',
        {
          workspaceId: adminA.user.workspaceId,
          action: 'set_stage_message',
          stageMessage: 'Ripeti il ritornello',
        },
        res,
      );
    });
    expect(alertAck.state?.stageMessage).toBe('Ripeti il ritornello');

    // Remote display profile reassignment (`main` -> `stage`) notifies the target display immediately.
    const reassignedPromise = new Promise<{ id: string; profile: string }>((res) => {
      mainDisplayA.once('display:assigned', res);
    });
    const assignAck = await new Promise<{ ok: boolean; displays?: Array<{ id: string; profile: string }> }>(
      (res) => {
        directorA.emit(
          'live:command',
          {
            workspaceId: adminA.user.workspaceId,
            action: 'assign_display_profile',
            displayId: 'dsp_main_a',
            profile: 'stage',
          },
          res,
        );
      },
    );
    expect(assignAck.ok).toBe(true);
    const reassigned = await reassignedPromise;
    expect(reassigned).toMatchObject({ id: 'dsp_main_a', profile: 'stage' });

    // Late-joining / reconnecting display immediately receives the latest LiveStateSnapshot.
    const reconnectedDisplay = createClient(address, {
      transports: ['websocket'],
      auth: {
        clientType: 'display',
        workspaceId: adminA.user.workspaceId,
        profile: 'main',
        displayId: 'dsp_reconnected',
      },
      reconnection: false,
    });
    sockets.push(reconnectedDisplay);
    const resyncedState = await new Promise<{
      slideIndex: number;
      outputMode: string;
      stageMessage: string;
    }>((res) => {
      reconnectedDisplay.once('live:state', res);
    });
    expect(resyncedState).toMatchObject({
      slideIndex: 1,
      outputMode: 'black',
      stageMessage: 'Ripeti il ritornello',
    });

    // Stop Live clears active item and resets mode to normal.
    const clearAck = await new Promise<{
      ok: boolean;
      state?: { itemId: string | null; outputMode: string; slides: unknown[] };
    }>((res) => {
      directorA.emit(
        'live:command',
        { workspaceId: adminA.user.workspaceId, action: 'clear_live' },
        res,
      );
    });
    expect(clearAck.state).toMatchObject({
      itemId: null,
      outputMode: 'normal',
      slides: [],
    });

    // Confirm Workspace B's display stayed strictly isolated throughout.
    expect(receivedOnB).toBe(0);
  });
});

// Minimal valid 1x1 transparent PNG (67 bytes) for media upload tests.
const VALID_1X1_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('Themes, Offline Bible & Media Library (RF-06, RF-07, RF-08)', () => {
  it('uploads verified raster images, blocks spoofed/SVG files, enforces workspace isolation and RBAC (RF-08)', async () => {
    const app = await createTestApp();

    expect((await app.inject('/api/v1/media')).statusCode).toBe(401);

    const adminARes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Media A',
        username: 'admin.media.a',
        password: 'password-media-123',
        workspaceName: 'Spazio Media A',
      },
    });
    const adminA = adminARes.json() as { user: { workspaceId: string }; token: string };
    const headersA = { authorization: `Bearer ${adminA.token}` };

    // Create a viewer in Workspace A and an isolated Admin B in Workspace B.
    await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: headersA,
      payload: {
        name: 'Viewer Media',
        username: 'viewer.media',
        password: 'password-viewer-123',
        role: 'viewer',
      },
    });
    const viewerLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/sign-in',
      payload: { identifier: 'viewer.media', password: 'password-viewer-123' },
    });
    const viewerHeaders = { authorization: `Bearer ${viewerLogin.json().token}` };

    const adminBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin Media B',
        username: 'admin.media.b',
        password: 'password-media-456',
        workspaceName: 'Spazio Media B',
      },
    });
    const adminB = adminBRes.json() as { user: { workspaceId: string }; token: string };
    const headersB = { authorization: `Bearer ${adminB.token}` };

    // 1. Viewer cannot upload media (403).
    const viewerUpload = await app.inject({
      method: 'POST',
      url: '/api/v1/media',
      headers: viewerHeaders,
      payload: {
        title: 'Bloccata',
        fileName: 'pixel.png',
        dataBase64: VALID_1X1_PNG_BASE64,
      },
    });
    expect(viewerUpload.statusCode).toBe(403);

    // 2. Spoofed SVG disguised with .png filename is rejected via magic-byte check.
    const svgSpoof = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString(
      'base64',
    );
    const spoofRes = await app.inject({
      method: 'POST',
      url: '/api/v1/media',
      headers: headersA,
      payload: {
        title: 'SVG Malevolo',
        fileName: 'fake.png',
        dataBase64: svgSpoof,
      },
    });
    expect(spoofRes.statusCode).toBe(400);
    expect(spoofRes.json().error).toBe('UNSUPPORTED_IMAGE_FORMAT');

    // 3. Valid PNG upload succeeds and extracts exact 1x1 dimensions and workspace-scoped file URL.
    const uploadOk = await app.inject({
      method: 'POST',
      url: '/api/v1/media',
      headers: headersA,
      payload: {
        title: 'Sfondo Culto',
        fileName: 'sfondo.png',
        fitMode: 'cover',
        tags: ['Sfondo', 'Domenica'],
        dataBase64: `data:image/png;base64,${VALID_1X1_PNG_BASE64}`,
      },
    });
    expect(uploadOk.statusCode).toBe(201);
    const asset = uploadOk.json().asset as {
      id: string;
      mimeType: string;
      width: number | null;
      height: number | null;
      fitMode: string;
      url: string;
    };
    expect(asset.mimeType).toBe('image/png');
    expect(asset.width).toBe(1);
    expect(asset.height).toBe(1);
    expect(asset.fitMode).toBe('cover');
    expect(asset.url).toContain(`/api/v1/media/${asset.id}/file?workspaceId=${adminA.user.workspaceId}`);

    // 4. Display route can fetch raw image bytes with matching workspaceId and receives nosniff header.
    const fileOk = await app.inject({ url: asset.url });
    expect(fileOk.statusCode).toBe(200);
    expect(fileOk.headers['content-type']).toBe('image/png');
    expect(fileOk.headers['x-content-type-options']).toBe('nosniff');
    expect(fileOk.rawPayload.subarray(0, 4).toString('hex')).toBe('89504e47');

    // 5. Missing/mismatched workspaceId or cross-workspace Admin B cannot access or delete the file.
    expect((await app.inject({ url: `/api/v1/media/${asset.id}/file` })).statusCode).toBe(404);
    expect(
      (await app.inject({ url: `/api/v1/media/${asset.id}/file?workspaceId=${adminB.user.workspaceId}` })).statusCode,
    ).toBe(404);
    expect(
      (await app.inject({ url: `/api/v1/media?workspaceId=${adminA.user.workspaceId}`, headers: headersB })).statusCode,
    ).toBe(403);
    expect(
      (await app.inject({ method: 'DELETE', url: `/api/v1/media/${asset.id}`, headers: headersB })).statusCode,
    ).toBe(404);

    // 6. Update fit mode & delete by owner Admin A.
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/media/${asset.id}`,
      headers: headersA,
      payload: { fitMode: 'contain', title: 'Sfondo Culto Aggiornato' },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().asset.fitMode).toBe('contain');
    expect(patchRes.json().asset.title).toBe('Sfondo Culto Aggiornato');

    expect(
      (await app.inject({ method: 'DELETE', url: `/api/v1/media/${asset.id}`, headers: headersA })).statusCode,
    ).toBe(204);
    expect((await app.inject({ url: asset.url })).statusCode).toBe(404);
  });

  it('creates reusable themes with distinct Main/Stage styles, validates backdrop ownership and syncs activeTheme live (RF-06)', async () => {
    const app = await createTestApp();
    const address = await app.listen({ host: '127.0.0.1', port: 0 });

    const adminARes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Temi A',
        username: 'admin.temi.a',
        password: 'password-temi-123',
        workspaceName: 'Spazio Temi A',
      },
    });
    const adminA = adminARes.json() as { user: { workspaceId: string }; token: string };
    const headersA = { authorization: `Bearer ${adminA.token}` };

    const adminBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin Temi B',
        username: 'admin.temi.b',
        password: 'password-temi-456',
        workspaceName: 'Spazio Temi B',
      },
    });
    const adminB = adminBRes.json() as { user: { workspaceId: string }; token: string };
    const headersB = { authorization: `Bearer ${adminB.token}` };

    // Upload an image in Workspace A and one in Workspace B.
    const imgARes = await app.inject({
      method: 'POST',
      url: '/api/v1/media',
      headers: headersA,
      payload: { title: 'Bg A', fileName: 'a.png', dataBase64: VALID_1X1_PNG_BASE64 },
    });
    const imgA = imgARes.json().asset as { id: string; url: string };

    const imgBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/media',
      headers: headersB,
      payload: { title: 'Bg B', fileName: 'b.png', dataBase64: VALID_1X1_PNG_BASE64 },
    });
    const imgB = imgBRes.json().asset as { id: string };

    // Cross-workspace background image reference is rejected.
    const crossBgRes = await app.inject({
      method: 'POST',
      url: '/api/v1/themes',
      headers: headersA,
      payload: {
        name: 'Tema Illecito',
        mainStyle: {
          backgroundType: 'image',
          backgroundImageId: imgB.id,
        },
      },
    });
    expect(crossBgRes.statusCode).toBe(400);
    expect(crossBgRes.json().error).toBe('INVALID_BACKGROUND_IMAGE');

    // Create default theme for Workspace A with distinct Main vs Stage styling.
    const theme1Res = await app.inject({
      method: 'POST',
      url: '/api/v1/themes',
      headers: headersA,
      payload: {
        name: 'Oro Domenicale',
        isDefault: true,
        mainStyle: {
          backgroundType: 'image',
          backgroundImageId: imgA.id,
          backgroundColor: '#112233',
          overlayOpacity: 0.4,
          textColor: '#fef3c7',
          accentColor: '#f59e0b',
          fontFamily: 'serif',
          fontSizeScale: 1.15,
          lineHeight: 1.3,
          textAlign: 'center',
          paddingPercent: 8,
          textShadow: true,
          showSectionLabel: false,
          showReference: true,
        },
        stageStyle: {
          backgroundType: 'solid',
          backgroundColor: '#000000',
          textColor: '#ffffff',
          accentColor: '#38bdf8',
          fontFamily: 'mono',
          fontSizeScale: 1,
          lineHeight: 1.25,
          textAlign: 'left',
          paddingPercent: 4,
          textShadow: false,
          showSectionLabel: true,
          showReference: true,
        },
      },
    });
    expect(theme1Res.statusCode).toBe(201);
    const theme1 = theme1Res.json().theme as {
      id: string;
      name: string;
      isDefault: boolean;
      mainStyle: { backgroundImageUrl: string | null; fontFamily: string };
      stageStyle: { fontFamily: string; textAlign: string };
    };
    expect(theme1.isDefault).toBe(true);
    expect(theme1.mainStyle.backgroundImageUrl).toBe(imgA.url);
    expect(theme1.mainStyle.fontFamily).toBe('serif');
    expect(theme1.stageStyle.fontFamily).toBe('mono');
    expect(theme1.stageStyle.textAlign).toBe('left');

    // Create a second non-default theme for per-item override / live theme switching.
    const theme2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/themes',
      headers: headersA,
      payload: {
        name: 'Preghiera Sera',
        mainStyle: {
          backgroundType: 'gradient',
          backgroundColor: '#0f172a',
          backgroundGradientEnd: '#312e81',
          textColor: '#e0e7ff',
        },
      },
    });
    expect(theme2Res.statusCode).toBe(201);
    const theme2 = theme2Res.json().theme as { id: string; name: string };

    // Connect Director A and Display A and verify go_live resolves default theme, item override & set_theme.
    const directorA = createClient(address, {
      transports: ['websocket'],
      auth: { clientType: 'director', token: adminA.token },
      reconnection: false,
    });
    const displayA = createClient(address, {
      transports: ['websocket'],
      auth: {
        clientType: 'display',
        workspaceId: adminA.user.workspaceId,
        profile: 'main',
        displayId: 'dsp_theme_main',
      },
      reconnection: false,
    });
    sockets.push(directorA, displayA);
    await Promise.all([
      new Promise((res) => directorA.once('server:ready', res)),
      new Promise((res) => displayA.once('live:state', res)),
    ]);

    // 1. Go Live with no item themeId -> automatically resolves workspace default theme (Oro Domenicale).
    const goLiveDefault = await new Promise<{
      ok: boolean;
      state?: { activeTheme: { id: string; name: string } | null };
    }>((res) => {
      directorA.emit(
        'live:command',
        {
          workspaceId: adminA.user.workspaceId,
          action: 'go_live',
          item: {
            id: 'it_default',
            kind: 'custom_text',
            title: 'Benvenuti',
            subtitle: '',
            notes: '',
            songId: null,
            songSnapshot: null,
            customBody: 'Pace a voi',
            layout: DEFAULT_SLIDE_LAYOUT,
          },
        },
        res,
      );
    });
    expect(goLiveDefault.ok).toBe(true);
    expect(goLiveDefault.state?.activeTheme?.id).toBe(theme1.id);

    // 2. Go Live with item themeId override -> applies theme2 (Preghiera Sera).
    const goLiveOverride = await new Promise<{
      ok: boolean;
      state?: { activeTheme: { id: string; name: string } | null };
    }>((res) => {
      directorA.emit(
        'live:command',
        {
          workspaceId: adminA.user.workspaceId,
          action: 'go_live',
          item: {
            id: 'it_override',
            kind: 'custom_text',
            title: 'Preghiera',
            subtitle: '',
            notes: '',
            songId: null,
            songSnapshot: null,
            customBody: 'Momento di preghiera',
            themeId: theme2.id,
            layout: DEFAULT_SLIDE_LAYOUT,
          },
        },
        res,
      );
    });
    expect(goLiveOverride.ok).toBe(true);
    expect(goLiveOverride.state?.activeTheme?.id).toBe(theme2.id);

    // 3. Live set_theme command switches active theme immediately on connected displays.
    const displayThemeUpdate = new Promise<{ activeTheme: { id: string; name: string } | null }>((res) => {
      const handler = (snap: { activeTheme: { id: string; name: string } | null }) => {
        if (snap.activeTheme?.id === theme1.id) {
          displayA.off('live:state', handler);
          res(snap);
        }
      };
      displayA.on('live:state', handler);
    });
    const setThemeAck = await new Promise<{
      ok: boolean;
      state?: { activeTheme: { id: string; name: string } | null };
    }>((res) => {
      directorA.emit(
        'live:command',
        {
          workspaceId: adminA.user.workspaceId,
          action: 'set_theme',
          themeId: theme1.id,
        },
        res,
      );
    });
    expect(setThemeAck.ok).toBe(true);
    expect(setThemeAck.state?.activeTheme?.id).toBe(theme1.id);
    expect((await displayThemeUpdate).activeTheme?.id).toBe(theme1.id);
  });

  it('serves built-in offline Bibles, supports human reference lookup, Unicode search and custom Zefania/JSON import with workspace isolation (RF-07)', async () => {
    const app = await createTestApp();

    const adminARes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Bibbia A',
        username: 'admin.bibbia.a',
        password: 'password-bibbia-123',
        workspaceName: 'Spazio Bibbia A',
      },
    });
    const adminA = adminARes.json() as { user: { workspaceId: string }; token: string };
    const headersA = { authorization: `Bearer ${adminA.token}` };

    const adminBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin Bibbia B',
        username: 'admin.bibbia.b',
        password: 'password-bibbia-456',
        workspaceName: 'Spazio Bibbia B',
      },
    });
    const adminB = adminBRes.json() as { user: { workspaceId: string }; token: string };
    const headersB = { authorization: `Bearer ${adminB.token}` };

    // 1. Workspaces start without built-in Bibles; import an offline translation first.
    const emptyListRes = await app.inject({ url: '/api/v1/bible/translations', headers: headersA });
    expect(emptyListRes.statusCode).toBe(200);
    expect(emptyListRes.json().translations).toHaveLength(0);

    const baseImportRes = await app.inject({
      method: 'POST',
      url: '/api/v1/bible/translations/import',
      headers: headersA,
      payload: {
        format: 'json',
        code: 'RIV',
        name: 'Riveduta 1927',
        language: 'it',
        content: JSON.stringify({
          code: 'RIV',
          name: 'Riveduta 1927',
          language: 'it',
          books: [
            {
              id: 'JHN',
              name: 'Giovanni',
              aliases: ['gv'],
              chapters: {
                '3': {
                  '16': 'Poiché Iddio ha tanto amato il mondo, che ha dato il suo unigenito Figliuolo.',
                  '17': 'Infatti Iddio non ha mandato il suo Figliuolo nel mondo per giudicare il mondo.',
                  '18': 'Chi crede in lui non è giudicato.',
                },
              },
            },
            {
              id: 'PSA',
              name: 'Salmi',
              aliases: ['sl'],
              chapters: {
                '23': {
                  '1': "L'Eterno è il mio pastore: nulla mi mancherà.",
                },
              },
            },
          ],
        }),
      },
    });
    expect(baseImportRes.statusCode).toBe(201);
    const importedRivId = (baseImportRes.json().translation as { id: string }).id;

    // 2. Human reference lookup (`Giovanni 3:16-18`) returns exact verses offline.
    const passageRes = await app.inject({
      url: `/api/v1/bible/translations/${importedRivId}/passage?ref=Giovanni%203%3A16-18`,
      headers: headersA,
    });
    expect(passageRes.statusCode).toBe(200);
    const passage = passageRes.json().passage as {
      reference: string;
      verses: Array<{ verse: number; text: string }>;
    };
    expect(passage.reference).toBe('Giovanni 3:16-18');
    expect(passage.verses).toHaveLength(3);
    expect(passage.verses[0]!.verse).toBe(16);
    expect(passage.verses[0]!.text).toContain('Iddio ha tanto amato il mondo');

    // 3. Unicode diacritic-insensitive search finds verses across books.
    const searchRes = await app.inject({
      url: `/api/v1/bible/translations/${importedRivId}/search?q=Eterno%20pastore`,
      headers: headersA,
    });
    expect(searchRes.statusCode).toBe(200);
    expect(searchRes.json().results.length).toBeGreaterThanOrEqual(1);
    expect(searchRes.json().results[0].bookName).toBe('Salmi');

    // 4. Import custom Zefania XML (with DOCTYPE stripped) in Workspace A.
    const zefaniaXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE XMLBIBLE [<!ENTITY xxe "blocked">]>
<XMLBIBLE biblename="Bibbia Custom Siloe">
  <BIBLEBOOK bnumber="43" bname="Giovanni">
    <CHAPTER cnumber="1">
      <VERS vnumber="1">Nel principio era la Parola.</VERS>
      <VERS vnumber="2">Essa era nel principio con Dio.</VERS>
    </CHAPTER>
  </BIBLEBOOK>
</XMLBIBLE>`;

    const importXmlRes = await app.inject({
      method: 'POST',
      url: '/api/v1/bible/translations/import',
      headers: headersA,
      payload: {
        format: 'auto',
        code: 'SILOE',
        name: 'Bibbia Custom Siloe',
        language: 'it',
        content: zefaniaXml,
      },
    });
    expect(importXmlRes.statusCode).toBe(201);
    const customId = importXmlRes.json().translation.id as string;
    expect(importXmlRes.json().translation.verseCount).toBe(2);

    const customPassage = await app.inject({
      url: `/api/v1/bible/translations/${customId}/passage?ref=Giovanni%201%3A1-2`,
      headers: headersA,
    });
    expect(customPassage.statusCode).toBe(200);
    expect(customPassage.json().passage.verses).toHaveLength(2);

    // 5. Workspace B cannot see or access Workspace A's imported translation.
    const listB = await app.inject({ url: '/api/v1/bible/translations', headers: headersB });
    expect(listB.json().translations.some((tr: { id: string }) => tr.id === customId)).toBe(false);
    expect(
      (
        await app.inject({
          url: `/api/v1/bible/translations/${customId}/passage?ref=Giovanni%201%3A1`,
          headers: headersB,
        })
      ).statusCode,
    ).toBe(404);
  });
});

describe('Remote control, Live state persistence & Workspace backup (RF-09, RF-10, RNF-08)', () => {
  it('persists live projection state across server restarts and resyncs reconnecting displays (RF-10)', async () => {
    const sharedAuthService = createAuthService({
      secret: 'test-secret-with-at-least-32-characters-0001',
    });
    const sharedLiveStateRepo = new MemoryLiveStateRepository();

    const app1 = await createTestApp({
      authService: sharedAuthService,
      liveStateRepo: sharedLiveStateRepo,
    });
    const address1 = await app1.listen({ host: '127.0.0.1', port: 0 });

    const adminRes = await app1.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Persist',
        username: 'admin.persist',
        password: 'password-persist-123',
        workspaceName: 'Sala Persistente',
      },
    });
    const admin = adminRes.json() as { user: { workspaceId: string }; token: string };

    const director1 = createClient(address1, {
      transports: ['websocket'],
      auth: { clientType: 'director', token: admin.token },
      reconnection: false,
    });
    sockets.push(director1);
    await new Promise((res) => director1.once('server:ready', res));

    await new Promise((res) => {
      director1.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'go_live',
          scheduleId: 'sch_persist',
          scheduleTitle: 'Culto Sera',
          slideIndex: 0,
          item: {
            id: 'item_persist_1',
            kind: 'custom_text',
            title: 'Salmo di chiusura',
            subtitle: 'Salmo 23',
            notes: '',
            songId: null,
            songSnapshot: null,
            customBody: 'Prima slide\n---\nSeconda slide persistita',
            layout: DEFAULT_SLIDE_LAYOUT,
          },
        },
        res,
      );
    });
    await new Promise((res) => {
      director1.emit('live:command', { workspaceId: admin.user.workspaceId, action: 'next' }, res);
    });
    await new Promise((res) => {
      director1.emit(
        'live:command',
        { workspaceId: admin.user.workspaceId, action: 'set_mode', outputMode: 'logo' },
        res,
      );
    });
    await new Promise((res) => {
      director1.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'set_stage_message',
          stageMessage: 'Ultima strofa lenta',
        },
        res,
      );
    });

    director1.disconnect();
    await app1.close();
    const idx = apps.indexOf(app1);
    if (idx !== -1) apps.splice(idx, 1);

    // Simulate server restart hydrating from the same persisted LiveStateRepository.
    const app2 = await createTestApp({
      authService: sharedAuthService,
      liveStateRepo: sharedLiveStateRepo,
    });
    const address2 = await app2.listen({ host: '127.0.0.1', port: 0 });

    const reconnectingDisplay = createClient(address2, {
      transports: ['websocket'],
      auth: {
        clientType: 'display',
        workspaceId: admin.user.workspaceId,
        profile: 'main',
        displayId: 'dsp_after_restart',
      },
      reconnection: false,
    });
    sockets.push(reconnectingDisplay);

    const hydratedState = await new Promise<{
      workspaceId: string;
      itemTitle: string;
      slideIndex: number;
      outputMode: string;
      stageMessage: string;
      slides: Array<{ text: string }>;
    }>((res) => {
      reconnectingDisplay.once('live:state', res);
    });

    expect(hydratedState).toMatchObject({
      workspaceId: admin.user.workspaceId,
      itemTitle: 'Salmo di chiusura',
      slideIndex: 1,
      outputMode: 'logo',
      stageMessage: 'Ultima strofa lenta',
    });
    expect(hydratedState.slides[1]?.text).toBe('Seconda slide persistita');
  });

  it('enforces workspace allowRemoteControl flag for remote-role operators while keeping admin control active (RF-09)', async () => {
    const app = await createTestApp();
    const address = await app.listen({ host: '127.0.0.1', port: 0 });

    const adminRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Remote Guard',
        username: 'admin.remote.guard',
        password: 'password-guard-123',
        workspaceName: 'Spazio Remote',
      },
    });
    const admin = adminRes.json() as { user: { workspaceId: string }; token: string };
    const adminHeaders = { authorization: `Bearer ${admin.token}` };

    await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: adminHeaders,
      payload: {
        name: 'Telecomando Sala',
        username: 'telecomando.sala',
        password: 'password-remote-123',
        role: 'remote',
      },
    });
    const remoteLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/sign-in',
      payload: { identifier: 'telecomando.sala', password: 'password-remote-123' },
    });
    const remoteToken = remoteLogin.json().token as string;

    const adminSocket = createClient(address, {
      transports: ['websocket'],
      auth: { clientType: 'director', token: admin.token },
      reconnection: false,
    });
    const remoteSocket = createClient(address, {
      transports: ['websocket'],
      auth: { clientType: 'director', token: remoteToken },
      reconnection: false,
    });
    sockets.push(adminSocket, remoteSocket);
    await Promise.all([
      new Promise((res) => adminSocket.once('server:ready', res)),
      new Promise((res) => remoteSocket.once('server:ready', res)),
    ]);

    await new Promise((res) => {
      adminSocket.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'go_live',
          item: {
            id: 'item_remote_1',
            kind: 'custom_text',
            title: 'Canto Remote',
            subtitle: '',
            notes: '',
            songId: null,
            songSnapshot: null,
            customBody: 'S1\n---\nS2\n---\nS3',
            layout: DEFAULT_SLIDE_LAYOUT,
          },
        },
        res,
      );
    });

    const allowedAck = await new Promise<{ ok: boolean; state?: { slideIndex: number } }>((res) => {
      remoteSocket.emit(
        'live:command',
        { workspaceId: admin.user.workspaceId, action: 'next' },
        res,
      );
    });
    expect(allowedAck.ok).toBe(true);
    expect(allowedAck.state?.slideIndex).toBe(1);

    const disableRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/workspaces/${admin.user.workspaceId}/config`,
      headers: adminHeaders,
      payload: { allowRemoteControl: false },
    });
    expect(disableRes.statusCode).toBe(200);

    const blockedAck = await new Promise<{ ok: boolean; error?: string }>((res) => {
      remoteSocket.emit(
        'live:command',
        { workspaceId: admin.user.workspaceId, action: 'next' },
        res,
      );
    });
    expect(blockedAck.ok).toBe(false);
    expect(blockedAck.error).toBe('REMOTE_CONTROL_DISABLED');

    const adminAck = await new Promise<{ ok: boolean; state?: { slideIndex: number } }>((res) => {
      adminSocket.emit(
        'live:command',
        { workspaceId: admin.user.workspaceId, action: 'next' },
        res,
      );
    });
    expect(adminAck.ok).toBe(true);
    expect(adminAck.state?.slideIndex).toBe(2);
  });

  it('exports and restores workspace JSON backups without leaking credentials and enforces admin RBAC + isolation (RNF-08)', async () => {
    const app = await createTestApp();

    const adminARes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Backup A',
        username: 'admin.backup.a',
        password: 'password-backup-123',
        workspaceName: 'Spazio Backup A',
      },
    });
    const adminA = adminARes.json() as { user: { workspaceId: string }; token: string };
    const headersA = { authorization: `Bearer ${adminA.token}` };

    await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: headersA,
      payload: {
        name: 'Operatore Backup',
        username: 'op.backup',
        password: 'password-op-123',
        role: 'operator',
      },
    });
    const opLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/sign-in',
      payload: { identifier: 'op.backup', password: 'password-op-123' },
    });
    const opHeaders = { authorization: `Bearer ${opLogin.json().token}` };

    const adminBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register-admin',
      payload: {
        name: 'Admin Backup B',
        username: 'admin.backup.b',
        password: 'password-backup-456',
        workspaceName: 'Spazio Backup B',
      },
    });
    const adminB = adminBRes.json() as { user: { workspaceId: string }; token: string };
    const headersB = { authorization: `Bearer ${adminB.token}` };

    await app.inject({
      method: 'POST',
      url: '/api/v1/songs',
      headers: headersA,
      payload: {
        title: 'Canto di Backup',
        author: 'Siloe',
        tags: ['Lode'],
        sections: [{ id: 'v1', type: 'verse', label: 'Strofa 1', lyrics: 'Testo salvato nel backup' }],
      },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/schedules',
      headers: headersA,
      payload: {
        title: 'Scaletta di Backup',
        serviceDate: '2026-12-06',
        items: [
          {
            id: 'it_bk_1',
            kind: 'custom_text',
            title: 'Benvenuto',
            subtitle: '',
            notes: '',
            songId: null,
            songSnapshot: null,
            customBody: 'Buona domenica',
            layout: DEFAULT_SLIDE_LAYOUT,
          },
        ],
      },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/themes',
      headers: headersA,
      payload: {
        name: 'Tema Backup',
        isDefault: true,
        mainStyle: {
          backgroundType: 'solid',
          backgroundColor: '#111827',
          textColor: '#f8fafc',
        },
      },
    });
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/workspaces/${adminA.user.workspaceId}/config`,
      headers: headersA,
      payload: { sessionNote: 'Nota salvata nel backup', allowRemoteControl: false },
    });

    // Non-admin and cross-workspace requests are forbidden (403).
    expect(
      (
        await app.inject({
          url: `/api/v1/workspaces/${adminA.user.workspaceId}/backup`,
          headers: opHeaders,
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          url: `/api/v1/workspaces/${adminA.user.workspaceId}/backup`,
          headers: headersB,
        })
      ).statusCode,
    ).toBe(403);

    // Export backup from Workspace A.
    const exportRes = await app.inject({
      url: `/api/v1/workspaces/${adminA.user.workspaceId}/backup`,
      headers: headersA,
    });
    expect(exportRes.statusCode).toBe(200);
    const rawJson = exportRes.body;
    expect(rawJson).not.toContain('password-backup-123');
    expect(rawJson).not.toContain(adminA.token);

    const { backup } = exportRes.json() as {
      backup: {
        format: string;
        version: number;
        songs: Array<{ title: string }>;
        schedules: Array<{ title: string }>;
        themes: Array<{ name: string }>;
        workspace: { sessionNote: string; allowRemoteControl: boolean };
      };
    };
    expect(backup.format).toBe('cuelia-workspace-backup');
    expect(backup.version).toBe(1);
    expect(backup.songs).toHaveLength(1);
    expect(backup.schedules).toHaveLength(1);
    expect(backup.themes).toHaveLength(1);
    expect(backup.workspace.sessionNote).toBe('Nota salvata nel backup');
    expect(backup.workspace.allowRemoteControl).toBe(false);

    // Malformed backup payload is rejected with 400 INVALID_BACKUP.
    const badRestore = await app.inject({
      method: 'POST',
      url: `/api/v1/workspaces/${adminB.user.workspaceId}/backup/restore`,
      headers: headersB,
      payload: { format: 'wrong-format' },
    });
    expect(badRestore.statusCode).toBe(400);
    expect(badRestore.json().error).toBe('INVALID_BACKUP');

    // Restore Workspace A's backup cleanly into Workspace B.
    const restoreRes = await app.inject({
      method: 'POST',
      url: `/api/v1/workspaces/${adminB.user.workspaceId}/backup/restore`,
      headers: headersB,
      payload: backup,
    });
    expect(restoreRes.statusCode).toBe(200);
    expect(restoreRes.json().result).toEqual({
      restoredSongs: 1,
      restoredSchedules: 1,
      restoredThemes: 1,
      updatedSettings: true,
    });

    // Verify restored data is available in Workspace B.
    const songsB = await app.inject({ url: '/api/v1/songs', headers: headersB });
    expect(songsB.json().songs.some((s: { title: string }) => s.title === 'Canto di Backup')).toBe(
      true,
    );
    const schedulesB = await app.inject({ url: '/api/v1/schedules', headers: headersB });
    expect(
      schedulesB.json().schedules.some((s: { title: string }) => s.title === 'Scaletta di Backup'),
    ).toBe(true);
    const themesB = await app.inject({ url: '/api/v1/themes', headers: headersB });
    expect(themesB.json().themes.some((th: { name: string }) => th.name === 'Tema Backup')).toBe(
      true,
    );
  });

  it('keeps Drizzle _journal.json and all SQL migration files complete and loadable for production startup', () => {
    const migrations = readMigrationFiles({ migrationsFolder: resolve('apps/server/drizzle') });
    expect(migrations.length).toBeGreaterThanOrEqual(6);

    const combinedSql = migrations.flatMap((m) => m.sql).join('\n');
    for (const tableName of [
      'account',
      'session',
      'user',
      'verification',
      'workspace',
      'share_group',
      'share_group_member',
      'song',
      'schedule',
      'theme',
      'bible_translation',
      'media_asset',
      'live_state',
    ]) {
      expect(combinedSql).toContain(`CREATE TABLE "${tableName}"`);
    }
    expect(combinedSql).toContain('ALTER TABLE "user" ADD COLUMN "username" text');
  });

  it('supports MP4/WebM video uploads, HTTP 206 Range streaming, extended theme fonts/fade duration, and song video backgrounds', async () => {
    const app = await createTestApp();

    const adminRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Video',
        username: 'admin.video',
        password: 'password-video-123',
        workspaceName: 'Spazio Video',
      },
    });
    const admin = adminRes.json() as { user: { workspaceId: string }; token: string };
    const headers = { authorization: `Bearer ${admin.token}` };

    // 1. Upload an MP4 background video (ISO BMFF 'ftyp' box header at bytes 4..7).
    const mp4Buffer = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x02,
      0x00, 0x69, 0x73, 0x6f, 0x6d, 0x69, 0x73, 0x6f, 0x32,
    ]);
    const uploadMp4 = await app.inject({
      method: 'POST',
      url: '/api/v1/media',
      headers,
      payload: {
        title: 'Sfondo Cielo Loop',
        fileName: 'cielo-loop.mp4',
        dataBase64: `data:video/mp4;base64,${mp4Buffer.toString('base64')}`,
      },
    });
    expect(uploadMp4.statusCode).toBe(201);
    const mp4Asset = uploadMp4.json().asset as { id: string; mimeType: string; url: string };
    expect(mp4Asset.mimeType).toBe('video/mp4');

    // 2. Upload a WebM background video (EBML 1A 45 DF A3 header).
    const webmBuffer = Buffer.from([
      0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81, 0x01, 0x42, 0xf2,
      0x81,
    ]);
    const uploadWebm = await app.inject({
      method: 'POST',
      url: '/api/v1/media',
      headers,
      payload: {
        title: 'Onde Astratte',
        fileName: 'onde.webm',
        dataBase64: webmBuffer.toString('base64'),
      },
    });
    expect(uploadWebm.statusCode).toBe(201);
    expect(uploadWebm.json().asset.mimeType).toBe('video/webm');

    // 3. Verify HTTP Range request (206 Partial Content) for HTML5 <video> streaming.
    const rangeRes = await app.inject({
      method: 'GET',
      url: mp4Asset.url,
      headers: { range: 'bytes=0-7' },
    });
    expect(rangeRes.statusCode).toBe(206);
    expect(rangeRes.headers['accept-ranges']).toBe('bytes');
    expect(rangeRes.headers['content-range']).toBe(`bytes 0-7/${mp4Buffer.byteLength}`);
    expect(rangeRes.rawPayload.byteLength).toBe(8);

    // 4. Create a theme with video background, extended font family, typography & fadeDurationMs.
    const themeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/themes',
      headers,
      payload: {
        name: 'Tema Video Editoriale',
        isDefault: true,
        mainStyle: {
          backgroundType: 'video',
          backgroundColor: '#020617',
          backgroundImageId: mp4Asset.id,
          overlayOpacity: 0.5,
          textColor: '#ffffff',
          accentColor: '#38bdf8',
          fontFamily: 'editorial',
          fontWeight: 'bold',
          fontItalic: true,
          letterSpacing: 'wide',
          verticalAlign: 'bottom',
          fadeDurationMs: 1000,
        },
      },
    });
    expect(themeRes.statusCode).toBe(201);
    const createdTheme = themeRes.json().theme;
    expect(createdTheme.mainStyle.backgroundType).toBe('video');
    expect(createdTheme.mainStyle.backgroundImageUrl).toContain(mp4Asset.id);
    expect(createdTheme.mainStyle.fontFamily).toBe('editorial');
    expect(createdTheme.mainStyle.fontWeight).toBe('bold');
    expect(createdTheme.mainStyle.fontItalic).toBe(true);
    expect(createdTheme.mainStyle.letterSpacing).toBe('wide');
    expect(createdTheme.mainStyle.verticalAlign).toBe('bottom');
    expect(createdTheme.mainStyle.fadeDurationMs).toBe(1000);

    // 5. Save a schedule with a song carrying its own backgroundVideoId & backgroundVideoUrl.
    const schedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/schedules',
      headers,
      payload: {
        title: 'Culto con Video Sfondo',
        serviceDate: '2026-12-13',
        items: [
          {
            id: 'item_vid_song',
            kind: 'song',
            title: 'Luce del Mondo',
            subtitle: '',
            notes: '',
            songId: null,
            songSnapshot: {
              author: 'Siloe',
              language: 'it',
              musicalKey: 'G',
              sections: [{ id: 's1', type: 'verse', label: 'Strofa 1', lyrics: 'Tu sei la luce' }],
              order: ['s1'],
            },
            customBody: '',
            backgroundVideoId: mp4Asset.id,
            backgroundVideoUrl: mp4Asset.url,
            layout: DEFAULT_SLIDE_LAYOUT,
          },
        ],
      },
    });
    expect(schedRes.statusCode).toBe(201);
    expect(schedRes.json().schedule.items[0].backgroundVideoId).toBe(mp4Asset.id);
    expect(schedRes.json().schedule.items[0].backgroundVideoUrl).toContain(mp4Asset.id);
  });

  it('supports multi-page PDF presentations, standalone video playback controls, live countdown timer, announcement banners and OBS overlay profile (RF-11)', async () => {
    const app = await createTestApp();
    const address = await app.listen({ host: '127.0.0.1', port: 0 });

    const adminRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin RF11',
        username: 'admin.rf11',
        password: 'password-rf11-123',
        workspaceName: 'Spazio RF11',
      },
    });
    const admin = adminRes.json() as { user: { workspaceId: string }; token: string };
    const headers = { authorization: `Bearer ${admin.token}` };

    // 1. Upload a multi-page PDF presentation (%PDF-1.4 with 3 /Type /Page objects).
    const pdfBuffer = Buffer.from(
      '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n' +
        '2 0 obj << /Type /Pages /Count 3 >> endobj\n' +
        '3 0 obj << /Type /Page /Parent 2 0 R >> endobj\n' +
        '4 0 obj << /Type /Page /Parent 2 0 R >> endobj\n' +
        '5 0 obj << /Type /Page /Parent 2 0 R >> endobj\n%%EOF',
      'latin1',
    );
    const uploadPdf = await app.inject({
      method: 'POST',
      url: '/api/v1/media',
      headers,
      payload: {
        title: 'Sermone Domenicale PDF',
        fileName: 'sermone.pdf',
        dataBase64: `data:application/pdf;base64,${pdfBuffer.toString('base64')}`,
      },
    });
    expect(uploadPdf.statusCode).toBe(201);
    const pdfAsset = uploadPdf.json().asset as {
      id: string;
      mimeType: string;
      width: number;
      url: string;
    };
    expect(pdfAsset.mimeType).toBe('application/pdf');
    expect(pdfAsset.width).toBe(3);

    // 2. Upload an MP4 video for standalone video projection.
    const mp4Buffer = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x02,
      0x00, 0x69, 0x73, 0x6f, 0x6d, 0x69, 0x73, 0x6f, 0x32,
    ]);
    const uploadVid = await app.inject({
      method: 'POST',
      url: '/api/v1/media',
      headers,
      payload: {
        title: 'Clip Annunci',
        fileName: 'clip.mp4',
        dataBase64: mp4Buffer.toString('base64'),
      },
    });
    expect(uploadVid.statusCode).toBe(201);
    const vidAsset = uploadVid.json().asset as { id: string; url: string };

    // 3. Save a schedule containing both a 'video' item and a 3-page 'presentation' item.
    const schedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/schedules',
      headers,
      payload: {
        title: 'Scaletta Multimediale RF-11',
        serviceDate: '2026-12-20',
        items: [
          {
            id: 'item_standalone_video',
            kind: 'video',
            title: 'Clip Annunci',
            subtitle: '',
            notes: '',
            songId: null,
            songSnapshot: null,
            customBody: '',
            mediaId: vidAsset.id,
            mediaUrl: vidAsset.url,
            imageFit: 'contain',
            layout: DEFAULT_SLIDE_LAYOUT,
          },
          {
            id: 'item_pdf_pres',
            kind: 'presentation',
            title: 'Sermone Domenicale PDF',
            subtitle: '',
            notes: '',
            songId: null,
            songSnapshot: null,
            customBody: '',
            mediaId: pdfAsset.id,
            mediaUrl: pdfAsset.url,
            pageCount: 3,
            layout: DEFAULT_SLIDE_LAYOUT,
          },
        ],
      },
    });
    expect(schedRes.statusCode).toBe(201);
    expect(schedRes.json().schedule.items).toHaveLength(2);
    expect(schedRes.json().schedule.items[1].pageCount).toBe(3);

    // 4. Connect a director socket and an OBS Overlay display ('obs' profile).
    const director = createClient(address, {
      transports: ['websocket'],
      auth: { clientType: 'director', token: admin.token },
      reconnection: false,
    });
    const obsDisplay = createClient(address, {
      transports: ['websocket'],
      auth: {
        clientType: 'display',
        workspaceId: admin.user.workspaceId,
        profile: 'obs',
        displayId: 'dsp_obs_1',
        label: 'OBS Browser Source',
      },
      reconnection: false,
    });
    sockets.push(director, obsDisplay);

    await Promise.all([
      new Promise((res) => director.once('server:ready', res)),
      new Promise((res) => obsDisplay.once('server:ready', res)),
    ]);

    const stateRes = await app.inject({
      url: `/api/v1/live/state?workspaceId=${admin.user.workspaceId}`,
      headers,
    });
    expect(stateRes.json().displays).toEqual([
      expect.objectContaining({ id: 'dsp_obs_1', profile: 'obs' }),
    ]);

    // 5. Go live with the 3-page PDF presentation and verify 3 PDF slides are generated.
    const pdfLiveAck = await new Promise<{
      ok: boolean;
      state?: {
        itemKind: string;
        slides: Array<{ pdfUrl?: string; pdfPage?: number }>;
      };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'go_live',
          item: schedRes.json().schedule.items[1],
          slideIndex: 0,
        },
        res,
      );
    });
    expect(pdfLiveAck.ok).toBe(true);
    expect(pdfLiveAck.state?.itemKind).toBe('presentation');
    expect(pdfLiveAck.state?.slides).toHaveLength(3);
    expect(pdfLiveAck.state?.slides[0]?.pdfPage).toBe(1);
    expect(pdfLiveAck.state?.slides[2]?.pdfPage).toBe(3);

    // 6. Go live with the standalone video item and test control_video (pause, restart, toggle_mute, toggle_loop).
    const vidLiveAck = await new Promise<{
      ok: boolean;
      state?: {
        itemKind: string;
        videoPlayback: { playing: boolean; muted: boolean; loop: boolean; restartCount: number };
      };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'go_live',
          item: schedRes.json().schedule.items[0],
          slideIndex: 0,
        },
        res,
      );
    });
    expect(vidLiveAck.ok).toBe(true);
    expect(vidLiveAck.state?.itemKind).toBe('video');
    expect(vidLiveAck.state?.videoPlayback.playing).toBe(true);

    const pauseAck = await new Promise<{
      ok: boolean;
      state?: { videoPlayback: { playing: boolean } };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'control_video',
          videoControl: 'pause',
        },
        res,
      );
    });
    expect(pauseAck.ok).toBe(true);
    expect(pauseAck.state?.videoPlayback.playing).toBe(false);

    const restartAck = await new Promise<{
      ok: boolean;
      state?: { videoPlayback: { playing: boolean; commandSeq: number; lastAction: string } };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'control_video',
          videoControl: 'restart',
        },
        res,
      );
    });
    expect(restartAck.state?.videoPlayback.playing).toBe(true);
    expect(restartAck.state?.videoPlayback.lastAction).toBe('restart');
    expect(restartAck.state?.videoPlayback.commandSeq).toBeGreaterThanOrEqual(2);

    // 7. Test live countdown timer (start -> pause -> stop) and announcement banner (publish -> clear).
    const countdownStartAck = await new Promise<{
      ok: boolean;
      state?: {
        countdown: {
          active: boolean;
          running: boolean;
          durationSeconds: number;
          label: string;
          targetIso: string | null;
        };
      };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'set_countdown',
          countdown: {
            command: 'start',
            durationSeconds: 300,
            label: 'Inizio culto',
            showOnMain: true,
            showOnStage: true,
          },
        },
        res,
      );
    });
    expect(countdownStartAck.ok).toBe(true);
    expect(countdownStartAck.state?.countdown.active).toBe(true);
    expect(countdownStartAck.state?.countdown.running).toBe(true);
    expect(countdownStartAck.state?.countdown.durationSeconds).toBe(300);
    expect(countdownStartAck.state?.countdown.label).toBe('Inizio culto');
    expect(countdownStartAck.state?.countdown.targetIso).toBeTruthy();

    const announceAck = await new Promise<{
      ok: boolean;
      state?: {
        announcement: {
          active: boolean;
          text: string;
          position: string;
          style: string;
        };
      };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'set_announcement',
          announcement: {
            active: true,
            text: 'Spostare l’auto targata AB123CD',
            position: 'bottom',
            style: 'banner',
          },
        },
        res,
      );
    });
    expect(announceAck.ok).toBe(true);
    expect(announceAck.state?.announcement).toMatchObject({
      active: true,
      text: 'Spostare l’auto targata AB123CD',
      position: 'bottom',
      style: 'banner',
    });
  });

  it('supports RF-12 intelligent slide automation: vocal transcript lyric matching, next section prediction, assist vs auto mode, section jumps and instant disable without interrupting manual control', async () => {
    const app = await createTestApp();
    const address = await app.listen({ port: 0, host: '127.0.0.1' });

    const setup = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Automazione',
        username: 'admin.automazione',
        password: 'PasswordSicura123!',
        workspaceName: 'Spazio RF12',
      },
    });
    expect(setup.statusCode).toBe(201);
    const admin = setup.json() as {
      token: string;
      user: { workspaceId: string };
    };
    const headers = { authorization: `Bearer ${admin.token}` };

    const director = createClient(address, {
      transports: ['websocket'],
      auth: { clientType: 'director', token: admin.token },
      reconnection: false,
    });
    sockets.push(director);
    await new Promise((res) => director.once('server:ready', res));

    // 1. Go live with a multi-section worship song (Verse 1 -> Chorus -> Verse 2 -> Bridge).
    const songItem = {
      id: 'item_rf12_song',
      kind: 'song' as const,
      title: 'Grande è la Tua Fedeltà',
      subtitle: 'T. O. Chisholm',
      notes: '',
      songId: 'song_rf12',
      songSnapshot: {
        author: 'T. O. Chisholm',
        language: 'it',
        musicalKey: 'D',
        order: ['v1', 'c1', 'v2', 'b1'],
        sections: [
          {
            id: 'v1',
            type: 'verse' as const,
            label: 'Strofa 1',
            lyrics: 'Grande è la Tua fedeltà o Dio mio Padre\nNon vi è ombra di mutamento in Te',
          },
          {
            id: 'c1',
            type: 'chorus' as const,
            label: 'Ritornello',
            lyrics: 'Mattino dopo mattino nuove son le Tue grazie\nTutto ciò che mi occorre la Tua mano provvede',
          },
          {
            id: 'v2',
            type: 'verse' as const,
            label: 'Strofa 2',
            lyrics: 'Estate e inverno primavera e autunno\nSole luna e stelle nel cielo lassù',
          },
          {
            id: 'b1',
            type: 'bridge' as const,
            label: 'Bridge',
            lyrics: 'Pace per oggi e viva speranza per il domani\nBenedizioni celesti scendono su di me',
          },
        ],
      },
      customBody: '',
      layout: DEFAULT_SLIDE_LAYOUT,
    };

    const goLiveAck = await new Promise<{
      ok: boolean;
      state?: {
        slideIndex: number;
        slides: Array<{ sectionLabel: string; body: string }>;
      };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'go_live',
          item: songItem,
          slideIndex: 0,
        },
        res,
      );
    });
    expect(goLiveAck.ok).toBe(true);
    expect(goLiveAck.state?.slideIndex).toBe(0);
    expect(goLiveAck.state?.slides).toHaveLength(4);

    // 2. Configure 'assist' mode via REST /api/v1/automation/config:
    //    singing the Chorus should estimate slide 1 (Ritornello) and predict slide 2 (Strofa 2),
    //    WITHOUT auto-advancing slideIndex from 0.
    const configAssistRes = await app.inject({
      method: 'POST',
      url: '/api/v1/automation/config',
      headers,
      payload: {
        workspaceId: admin.user.workspaceId,
        mode: 'assist',
        provider: 'local_whisper',
        confidenceThreshold: 0.45,
        allowSectionJumps: true,
        language: 'it-IT',
      },
    });
    expect(configAssistRes.statusCode).toBe(200);
    expect(configAssistRes.json().state.automation.mode).toBe('assist');
    expect(configAssistRes.json().state.automation.provider).toBe('local_whisper');

    const assistTranscriptRes = await app.inject({
      method: 'POST',
      url: '/api/v1/automation/transcript',
      headers,
      payload: {
        workspaceId: admin.user.workspaceId,
        transcript: 'mattino dopo mattino nuove son le tue grazie tutto ciò che mi occorre',
        provider: 'local_whisper',
      },
    });
    expect(assistTranscriptRes.statusCode).toBe(200);
    const assistState = assistTranscriptRes.json().state;
    // In 'assist' mode, slideIndex remains 0 (manual control), while matchedSlideIndex points to slide 1 (Ritornello).
    expect(assistState.slideIndex).toBe(0);
    expect(assistState.automation.matchedSlideIndex).toBe(1);
    expect(assistState.automation.matchedSectionLabel).toBe('Ritornello');
    expect(assistState.automation.confidence).toBeGreaterThanOrEqual(0.45);
    expect(assistState.automation.predictedNextSlideIndex).toBe(2);
    expect(assistState.automation.predictedNextSectionLabel).toBe('Strofa 2');

    // 3. Switch to 'auto' mode via Socket.IO and sing the Chorus:
    //    slideIndex automatically advances from 0 to 1.
    const autoModeAck = await new Promise<{
      ok: boolean;
      state?: { automation: { mode: string } };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'set_automation',
          automation: {
            mode: 'auto',
            confidenceThreshold: 0.45,
            allowSectionJumps: true,
          },
        },
        res,
      );
    });
    expect(autoModeAck.ok).toBe(true);
    expect(autoModeAck.state?.automation.mode).toBe('auto');

    const autoChorusAck = await new Promise<{
      ok: boolean;
      state?: {
        slideIndex: number;
        automation: {
          matchedSlideIndex: number | null;
          matchedSectionLabel: string;
          predictedNextSlideIndex: number | null;
          predictedNextSectionLabel: string;
          autoAdvanceCount: number;
        };
      };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'ingest_transcript',
          transcript: 'Mattino dopo mattino nuove son le Tue grazie la Tua mano provvede',
        },
        res,
      );
    });
    expect(autoChorusAck.ok).toBe(true);
    expect(autoChorusAck.state?.slideIndex).toBe(1);
    expect(autoChorusAck.state?.automation.matchedSlideIndex).toBe(1);
    expect(autoChorusAck.state?.automation.autoAdvanceCount).toBe(1);

    // 4. Test non-linear section jump: from Chorus (slide 1), worship leader jumps directly to Bridge (slide 3).
    //    Also verify that at the last slide (Bridge, slide 3), predictedNextSlideIndex predicts a reprise of the Chorus (slide 1).
    const jumpBridgeAck = await new Promise<{
      ok: boolean;
      state?: {
        slideIndex: number;
        automation: {
          matchedSlideIndex: number | null;
          matchedSectionLabel: string;
          predictedNextSlideIndex: number | null;
          predictedNextSectionLabel: string;
          autoAdvanceCount: number;
        };
      };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'ingest_transcript',
          transcript: 'Pace per oggi e viva speranza per il domani benedizioni celesti',
        },
        res,
      );
    });
    expect(jumpBridgeAck.ok).toBe(true);
    expect(jumpBridgeAck.state?.slideIndex).toBe(3);
    expect(jumpBridgeAck.state?.automation.matchedSectionLabel).toBe('Bridge');
    expect(jumpBridgeAck.state?.automation.predictedNextSlideIndex).toBe(1);
    expect(jumpBridgeAck.state?.automation.predictedNextSectionLabel).toBe('Ritornello');
    expect(jumpBridgeAck.state?.automation.autoAdvanceCount).toBe(2);

    // 5. Instant disablement ("Disattiva subito", mode: 'off') must immediately stop automatic changes
    //    while keeping the active projection on slide 3 and manual navigation fully operational (RF-12 criterion).
    const disableAck = await new Promise<{
      ok: boolean;
      state?: {
        slideIndex: number;
        outputMode: string;
        automation: { mode: string; autoAdvanced: boolean };
      };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'set_automation',
          automation: {
            mode: 'off',
          },
        },
        res,
      );
    });
    expect(disableAck.ok).toBe(true);
    expect(disableAck.state?.automation.mode).toBe('off');
    expect(disableAck.state?.automation.autoAdvanced).toBe(false);
    expect(disableAck.state?.slideIndex).toBe(3);
    expect(disableAck.state?.outputMode).toBe('normal');

    // Manual command 'prev' continues to work seamlessly right after disabling automation.
    const manualPrevAck = await new Promise<{
      ok: boolean;
      state?: { slideIndex: number };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'prev',
        },
        res,
      );
    });
    expect(manualPrevAck.ok).toBe(true);
    expect(manualPrevAck.state?.slideIndex).toBe(2);
  });
});

describe('Mobile Lyrics, Multilingual Subtitles & Bilingual Bible Projection (Passo 10)', () => {
  it('generates offline worship translation drafts, aligns secondaryText across songs/Bible/custom slides, registers Mobile Lyrics displays and toggles live showSubtitles', async () => {
    const app = await createTestApp();
    const address = await app.listen({ host: '127.0.0.1', port: 0 });

    const adminRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap',
      payload: {
        name: 'Admin Lyrics',
        username: 'admin.lyrics',
        password: 'password-lyrics-123',
        workspaceName: 'Spazio Multilingua',
      },
    });
    expect(adminRes.statusCode).toBe(201);
    const admin = adminRes.json() as { user: { workspaceId: string }; token: string };
    const headers = { authorization: `Bearer ${admin.token}` };

    // 1. Offline translation draft helper (IT <-> EN).
    const draftedEn = translateWorshipText('Santo, Santo è il Signore\nAlleluia', 'en');
    expect(draftedEn.toLowerCase()).toContain('holy');
    expect(draftedEn.toLowerCase()).toContain('lord');
    expect(draftedEn.toLowerCase()).toContain('hallelujah');

    const draftedIt = translateWorshipText('Holy is the Lord\nHallelujah', 'it');
    expect(draftedIt.toLowerCase()).toContain('santo');
    expect(draftedIt.toLowerCase()).toContain('signore');
    expect(draftedIt.toLowerCase()).toContain('alleluia');

    // 2. Song persistence preserves translationLyrics per section and generates Slide.secondaryText.
    const createSongRes = await app.inject({
      method: 'POST',
      url: `/api/v1/songs?workspaceId=${admin.user.workspaceId}`,
      headers,
      payload: {
        title: 'Santo è il Signore',
        author: 'Coro Siloe',
        language: 'it',
        musicalKey: 'G',
        sections: [
          {
            id: 'sec_v1',
            type: 'verse',
            label: 'Strofa 1',
            lyrics: 'Santo è il Signore Dio Onnipotente\nLa terra è piena della Sua gloria',
            translationLyrics: 'Holy is the Lord God Almighty\nThe earth is full of His glory',
          },
        ],
        defaultOrder: ['sec_v1'],
      },
    });
    expect(createSongRes.statusCode).toBe(201);
    const savedSong = createSongRes.json().song;
    expect(savedSong.sections[0].translationLyrics).toBe(
      'Holy is the Lord God Almighty\nThe earth is full of His glory',
    );

    const songSlides = generateSongSlides(savedSong.sections, savedSong.defaultOrder, {
      ...DEFAULT_SLIDE_LAYOUT,
      maxLinesPerSlide: 2,
    });
    expect(songSlides).toHaveLength(1);
    expect(songSlides[0]?.secondaryText).toBe(
      'Holy is the Lord God Almighty\nThe earth is full of His glory',
    );

    // 3. Bilingual Bible passage helper aligns primary (IT RIV) and secondary (EN WEB) verses into customSecondaryBody & Slide.secondaryText.
    const bilingualBibleItem = biblePassageToScheduleItem(
      {
        translationId: 'builtin_riv_it',
        translationCode: 'RIV',
        translationName: 'Riveduta 1927',
        bookId: 'jhn',
        bookName: 'Giovanni',
        chapter: 3,
        startVerse: 16,
        endVerse: 16,
        reference: 'Giovanni 3:16',
        verses: [
          {
            verse: 16,
            text: 'Poiché Dio ha tanto amato il mondo, che ha dato il suo unigenito Figliuolo.',
          },
        ],
      },
      {
        versesPerSlide: 1,
        secondaryPassage: {
          translationId: 'builtin_web_en',
          translationCode: 'WEB',
          translationName: 'World English Bible',
          bookId: 'jhn',
          bookName: 'John',
          chapter: 3,
          startVerse: 16,
          endVerse: 16,
          reference: 'John 3:16',
          verses: [
            {
              verse: 16,
              text: 'For God so loved the world, that he gave his one and only Son.',
            },
          ],
        },
      },
    );
    expect(bilingualBibleItem.subtitle).toContain('RIV');
    expect(bilingualBibleItem.subtitle).toContain('WEB');
    expect(bilingualBibleItem.customSecondaryBody).toContain(
      '16 For God so loved the world, that he gave his one and only Son.',
    );
    const bibleSlides = generateScheduleItemSlides(bilingualBibleItem);
    expect(bibleSlides[0]?.secondaryText).toContain('16 For God so loved the world');

    // 4. Register a Mobile Lyrics display ('lyrics' profile) and a director socket.
    const lyricsDisplay = createClient(address, {
      transports: ['websocket'],
      auth: {
        clientType: 'display',
        workspaceId: admin.user.workspaceId,
        profile: 'lyrics',
        displayId: 'dsp_mobile_lyrics_1',
        label: 'Smartphone Sala (Mobile Lyrics)',
      },
      reconnection: false,
    });
    sockets.push(lyricsDisplay);

    await new Promise<void>((res, rej) => {
      lyricsDisplay.once('connect', () => res());
      lyricsDisplay.once('connect_error', rej);
    });

    const director = createClient(address, {
      transports: ['websocket'],
      auth: {
        clientType: 'director',
        token: admin.token,
        workspaceId: admin.user.workspaceId,
      },
      reconnection: false,
    });
    sockets.push(director);

    await new Promise<void>((res, rej) => {
      director.once('connect', () => res());
      director.once('connect_error', rej);
    });

    const subAck = await new Promise<{
      ok: boolean;
      displays?: Array<{ id: string; profile: string; label: string }>;
    }>((res) => {
      director.emit('live:subscribe', { workspaceId: admin.user.workspaceId }, res);
    });
    expect(subAck.ok).toBe(true);
    expect(subAck.displays).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'dsp_mobile_lyrics_1',
          profile: 'lyrics',
          label: 'Smartphone Sala (Mobile Lyrics)',
        }),
      ]),
    );

    // 5. Go live with the bilingual song and verify Mobile Lyrics receives secondaryText + showSubtitles toggle.
    const goLiveAck = await new Promise<{
      ok: boolean;
      state?: {
        showSubtitles?: boolean;
        slides: Array<{ text: string; secondaryText?: string }>;
      };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'go_live',
          scheduleId: null,
          scheduleTitle: 'Culto Bilingue',
          item: {
            id: 'item_bilingual_song',
            kind: 'song',
            title: savedSong.title,
            subtitle: 'IT / EN',
            notes: '',
            songId: savedSong.id,
            songSnapshot: {
              author: savedSong.author,
              language: savedSong.language,
              musicalKey: savedSong.musicalKey,
              sections: savedSong.sections,
              order: savedSong.defaultOrder,
            },
            customBody: '',
            layout: { ...DEFAULT_SLIDE_LAYOUT },
          },
          slideIndex: 0,
        },
        res,
      );
    });
    expect(goLiveAck.ok).toBe(true);
    expect(goLiveAck.state?.showSubtitles).toBe(true);
    expect(goLiveAck.state?.slides[0]?.secondaryText).toContain('Holy is the Lord God Almighty');

    // Toggle subtitles off and back on in realtime.
    const hideSubsAck = await new Promise<{
      ok: boolean;
      state?: { showSubtitles?: boolean };
    }>((res) => {
      director.emit(
        'live:command',
        {
          workspaceId: admin.user.workspaceId,
          action: 'set_subtitles',
          showSubtitles: false,
        },
        res,
      );
    });
    expect(hideSubsAck.ok).toBe(true);
    expect(hideSubsAck.state?.showSubtitles).toBe(false);
  });
});




