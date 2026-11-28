import { afterEach, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import { DEFAULT_SLIDE_LAYOUT, type LiveCommandAction, type LiveCommandAck, type LiveStateSnapshot } from '../../../../../packages/contracts/src/index.js';
import { buildApp } from '../../app.js';
import { MemoryLiveStateRepository } from './live-state-repository.js';

const apps: Awaited<ReturnType<typeof buildApp>>[] = [];
const sockets: Socket[] = [];
afterEach(async () => {
  sockets.splice(0).forEach(socket => socket.disconnect());
  await Promise.all(apps.splice(0).map(app => app.close()));
});

async function setup() {
  const repo = new MemoryLiveStateRepository();
  const app = await buildApp({ logger: false, databaseUrl: '', authSecret: 'test-secret-with-at-least-32-characters-0001', liveStateRepo: repo });
  apps.push(app);
  const response = await app.inject({ method: 'POST', url: '/api/v1/auth/bootstrap', payload: {
    name: 'Integration', username: 'integration', password: 'password-test-123', workspaceName: 'REST',
  } });
  expect(response.statusCode).toBe(201);
  const { token, user } = response.json();
  const headers = { authorization: `Bearer ${token}` };
  const command = (payload: unknown, auth = headers) => app.inject({ method: 'POST', url: '/api/v1/live/commands', headers: auth, payload: payload as Record<string, unknown> });
  return { app, repo, token, user, headers, command };
}
const item = { id: 'rest-item', kind: 'custom_text', title: 'REST song', customBody: 'Prima strofa\n\nSeconda strofa', layout: DEFAULT_SLIDE_LAYOUT };

it('controls every live action over HTTP without a director and persists state', async () => {
  const { app, repo, user, headers, command } = await setup();
  const commands: Record<Exclude<LiveCommandAction, 'assign_display_profile'>, Record<string, unknown>> = {
    go_live: { item }, next: {}, prev: {}, goto: { slideIndex: 1 },
    set_mode: { outputMode: 'black' }, set_theme: { themeId: null },
    set_background_video: { backgroundVideoUrl: null }, control_video: { videoControl: 'pause' },
    set_countdown: { countdown: { command: 'start', durationSeconds: 60 } },
    set_announcement: { announcement: { text: 'Benvenuti' } },
    set_automation: { automation: { mode: 'assist', provider: 'manual_feed' } },
    ingest_transcript: { transcript: 'Seconda strofa' }, set_subtitles: { showSubtitles: false },
    set_stage_message: { stageMessage: 'Pronti' }, clear_live: {},
  };
  for (const [action, fields] of Object.entries(commands)) {
    const res = await command({ action, ...fields });
    expect(res.statusCode, `${action}: ${res.body}`).toBe(200);
    expect(res.json().ok).toBe(true);
    expect(await repo.findByWorkspace(user.workspaceId)).toEqual(res.json().state);
  }
  const state = (await app.inject({ url: '/api/v1/live/state', headers })).json().state;
  expect(state.itemId).toBeNull();
  expect(state.stageMessage).toBe('');
  expect((await command({ action: 'assign_display_profile', displayId: 'missing', profile: 'stage' })).statusCode).toBe(404);
});

it('broadcasts REST commands to displays and shares the executor with WebSocket commands', async () => {
  const { app, token, user, command } = await setup();
  const address = await app.listen({ host: '127.0.0.1', port: 0 });
  const display = io(address, { transports: ['websocket'], reconnection: false, auth: { clientType: 'display', workspaceId: user.workspaceId, displayId: 'rest-display' } });
  sockets.push(display);
  await new Promise(resolve => display.once('server:ready', resolve));
  const updated = new Promise<LiveStateSnapshot>(resolve => display.once('live:state', resolve));
  const live = await command({ action: 'go_live', item });
  expect((await updated).version).toBe(live.json().state.version);
  const assigned = new Promise<{ profile: string }>(resolve => display.once('display:assigned', resolve));
  const assignment = await command({ action: 'assign_display_profile', displayId: 'rest-display', profile: 'stage' });
  expect(assignment.statusCode).toBe(200);
  expect((await assigned).profile).toBe('stage');
  const director = io(address, { transports: ['websocket'], reconnection: false, auth: { clientType: 'director', token } });
  sockets.push(director);
  await new Promise(resolve => director.once('server:ready', resolve));
  const ack = await new Promise<LiveCommandAck>(resolve => director.emit('live:command', { action: 'next' }, resolve));
  expect(ack.ok).toBe(true);
  expect(ack.state?.slideIndex).toBe(1);
  expect((await command({ action: 'prev' })).json().state.slideIndex).toBe(0);
});

it('rejects unauthenticated, viewer, cross-workspace and malformed requests without changing live state', async () => {
  const { app, headers, command } = await setup();
  expect((await command({ action: 'next' }, {} as typeof headers)).statusCode).toBe(401);
  expect((await command({ action: 'next', workspaceId: 'another-workspace' })).statusCode).toBe(403);
  const before = (await app.inject({ url: '/api/v1/live/state', headers })).json().state;
  for (const payload of [[], { action: 'unknown' }, { action: 'next', workspaceId: 42 }, { action: 'go_live', item: [] }, { action: 'goto', slideIndex: -1 }, { action: 'set_mode', outputMode: 'wrong' }]) {
    expect((await command(payload)).statusCode).toBe(400);
  }
  expect((await app.inject({ url: '/api/v1/live/state', headers })).json().state).toEqual(before);
  await app.inject({ method: 'POST', url: '/api/v1/users', headers, payload: { name: 'Viewer', username: 'viewer', password: 'password-test-123', role: 'viewer' } });
  const login = await app.inject({ method: 'POST', url: '/api/v1/auth/sign-in', payload: { identifier: 'viewer', password: 'password-test-123' } });
  expect((await command({ action: 'next' }, { authorization: `Bearer ${login.json().token}` })).statusCode).toBe(403);
});

it('provides authenticated stateless preview and translation drafts without changing live output', async () => {
  const { app, headers, command } = await setup();
  const before = (await app.inject({ url: '/api/v1/live/state', headers })).json().state;
  const preview = await app.inject({ method: 'POST', url: '/api/v1/live/preview', headers, payload: { item } });
  expect(preview.statusCode).toBe(200);
  expect(preview.json().slides.length).toBe(2);
  const translated = await app.inject({ method: 'POST', url: '/api/v1/translations/draft', headers, payload: { text: 'Alleluia', targetLanguage: 'en' } });
  expect(translated.statusCode).toBe(200);
  expect(translated.json().text).toBeTruthy();
  expect((await app.inject({ url: '/api/v1/live/state', headers })).json().state).toEqual(before);
  const invalid = await app.inject({ method: 'POST', url: '/api/v1/translations/draft', headers, payload: { text: 'Alleluia', targetLanguage: 'fr' } });
  expect(invalid.statusCode).toBe(400);
  expect((await app.inject({ method: 'POST', url: '/api/v1/live/preview', payload: { item } })).statusCode).toBe(401);
  const live = await command({ action: 'go_live', item });
  expect(live.json().state.slides).toEqual(preview.json().slides);
});

it('enforces remote-control settings and theme lookup over REST and keeps automation aliases compatible', async () => {
  const { app, user, headers, repo, command } = await setup();
  expect((await command({ action: 'set_theme', themeId: 'missing-theme' })).statusCode).toBe(404);
  await app.inject({ method: 'POST', url: '/api/v1/users', headers, payload: {
    name: 'Remote', username: 'remote', password: 'password-test-123', role: 'remote',
  } });
  const login = await app.inject({ method: 'POST', url: '/api/v1/auth/sign-in', payload: { identifier: 'remote', password: 'password-test-123' } });
  const remoteHeaders = { authorization: `Bearer ${login.json().token}` };
  await app.inject({ method: 'PATCH', url: `/api/v1/workspaces/${user.workspaceId}/config`, headers, payload: { allowRemoteControl: false } });
  const denied = await command({ action: 'next' }, remoteHeaders);
  expect(denied.statusCode).toBe(403);
  expect(denied.json().error).toBe('REMOTE_CONTROL_DISABLED');
  await app.inject({ method: 'PATCH', url: `/api/v1/workspaces/${user.workspaceId}/config`, headers, payload: { allowRemoteControl: true } });
  expect((await command({ action: 'next' }, remoteHeaders)).statusCode).toBe(200);
  const config = await app.inject({ method: 'POST', url: '/api/v1/automation/config', headers, payload: { mode: 'assist', provider: 'manual_feed' } });
  expect(config.statusCode).toBe(200);
  const transcript = await app.inject({ method: 'POST', url: '/api/v1/automation/transcript', headers, payload: { text: 'Alleluia', final: true } });
  expect(transcript.statusCode).toBe(200);
  expect(transcript.json().automation.lastTranscript).toBe('Alleluia');
  expect(await repo.findByWorkspace(user.workspaceId)).toEqual(transcript.json().state);
});
