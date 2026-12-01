import { afterEach, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import {
  DEFAULT_SLIDE_LAYOUT,
  biblePassageToScheduleItem,
  countdownToScheduleItem,
  songToScheduleItem,
  type LiveCommandAction,
  type LiveCommandAck,
  type LiveStateSnapshot,
} from '../../../../../packages/contracts/src/index.js';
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

it('generates QR codes and launch links for remote and displays over REST with auth and validation', async () => {
  const { app, user, headers } = await setup();

  expect((await app.inject({ url: '/api/v1/live/launch-links' })).statusCode).toBe(401);
  expect((await app.inject({ url: '/api/v1/live/qr?target=remote' })).statusCode).toBe(401);

  expect((await app.inject({ url: '/api/v1/live/launch-links?workspaceId=other-ws', headers })).statusCode).toBe(403);
  expect((await app.inject({ url: '/api/v1/live/qr?workspaceId=other-ws&target=remote', headers })).statusCode).toBe(403);

  const invalidBase = await app.inject({ url: '/api/v1/live/launch-links?baseUrl=javascript:alert(1)', headers });
  expect(invalidBase.statusCode).toBe(400);
  expect(invalidBase.json().error).toBe('INVALID_BASE_URL');

  const invalidTarget = await app.inject({ url: '/api/v1/live/qr?target=unknown', headers });
  expect(invalidTarget.statusCode).toBe(400);
  expect(invalidTarget.json().error).toBe('INVALID_QR_TARGET');

  const invalidFormat = await app.inject({ url: '/api/v1/live/qr?target=remote&format=gif', headers });
  expect(invalidFormat.statusCode).toBe(400);
  expect(invalidFormat.json().error).toBe('INVALID_QR_FORMAT');

  const launchRes = await app.inject({
    url: '/api/v1/live/launch-links?baseUrl=http://192.168.1.42:3000',
    headers,
  });
  expect(launchRes.statusCode).toBe(200);
  const launchBody = launchRes.json();
  expect(launchBody.workspaceId).toBe(user.workspaceId);
  expect(launchBody.baseUrl).toBe('http://192.168.1.42:3000');
  expect(launchBody.links.map((entry: { target: string }) => entry.target)).toEqual([
    'remote',
    'main',
    'stage',
    'obs',
    'lyrics',
  ]);
  const remoteEntry = launchBody.links.find((entry: { target: string }) => entry.target === 'remote');
  expect(remoteEntry.url).toBe(
    `http://192.168.1.42:3000/remote?workspace=${encodeURIComponent(user.workspaceId)}`,
  );
  expect(remoteEntry.qrSvg).toContain('<svg');

  const svgRes = await app.inject({
    url: '/api/v1/live/qr?target=stage&baseUrl=https://cuelia.example.org',
    headers,
  });
  expect(svgRes.statusCode).toBe(200);
  expect(svgRes.headers['content-type']).toContain('image/svg+xml');
  expect(svgRes.body).toContain('<svg');

  const jsonRes = await app.inject({
    url: '/api/v1/live/qr?target=main&format=json&baseUrl=https://cuelia.example.org',
    headers,
  });
  expect(jsonRes.statusCode).toBe(200);
  expect(jsonRes.json().url).toBe(
    `https://cuelia.example.org/display/main?workspace=${encodeURIComponent(user.workspaceId)}`,
  );
  expect(jsonRes.json().qrSvg).toContain('<svg');

  const pngRes = await app.inject({
    url: '/api/v1/live/qr?target=remote&format=png&baseUrl=https://cuelia.example.org',
    headers,
  });
  expect(pngRes.statusCode).toBe(200);
  expect(pngRes.headers['content-type']).toContain('image/png');
  expect(pngRes.rawPayload.subarray(0, 4).toString('hex')).toBe('89504e47');
});

it('projects countdown schedule items on go_live and imports full-format Bibles (array JSON & OSIS milestones)', async () => {
  const { app, headers, command } = await setup();

  const countdownItem = countdownToScheduleItem({
    durationSeconds: 180,
    label: 'Inizio culto',
    showOnMain: true,
    showOnStage: true,
  });
  const liveCountdown = await command({ action: 'go_live', item: countdownItem });
  expect(liveCountdown.statusCode).toBe(200);
  expect(liveCountdown.json().state.itemKind).toBe('countdown');
  expect(liveCountdown.json().state.countdown.active).toBe(true);
  expect(liveCountdown.json().state.countdown.running).toBe(true);
  expect(liveCountdown.json().state.countdown.durationSeconds).toBe(180);
  expect(liveCountdown.json().state.countdown.label).toBe('Inizio culto');

  const arrayJsonImport = await app.inject({
    method: 'POST',
    url: '/api/v1/bible/translations/import',
    headers,
    payload: {
      format: 'auto',
      code: 'NR06',
      name: 'Nuova Riveduta 2006',
      language: 'it',
      content: JSON.stringify([
        {
          abbrev: 'gn',
          name: 'Genesi',
          chapters: [['In principio Dio creò i cieli e la terra.']],
        },
      ]),
    },
  });
  expect(arrayJsonImport.statusCode).toBe(201);
  expect(arrayJsonImport.json().translation.code).toBe('NR06');

  const osisMilestoneImport = await app.inject({
    method: 'POST',
    url: '/api/v1/bible/translations/import',
    headers,
    payload: {
      format: 'osis_xml',
      code: 'WEB',
      name: 'World English Bible',
      language: 'en',
      content:
        '<osis><osisText><div type="book"><chapter osisID="John.3"><verse sID="John.3.16" osisID="John.3.16"/>For God so loved the world.<verse eID="John.3.16"/></chapter></div></osisText></osis>',
    },
  });
  expect(osisMilestoneImport.statusCode).toBe(201);
  expect(osisMilestoneImport.json().translation.code).toBe('WEB');

  const batchSongRes = await app.inject({
    method: 'POST',
    url: '/api/v1/songs/import-batch',
    headers,
    payload: {
      format: 'auto',
      files: [
        {
          filename: 'Santo_Santo_Santo.txt',
          content: 'Santo, santo, santo\nSignore onnipotente\n\nTutta la terra è piena',
        },
        {
          filename: 'Alabanza_Eterna.txt',
          content: 'Te alabamos Señor\nPor tu gran amor',
        },
      ],
    },
  });
  expect(batchSongRes.statusCode).toBe(201);
  expect(batchSongRes.json().importedCount).toBe(2);
  expect(batchSongRes.json().songs.map((s: { title: string }) => s.title)).toEqual([
    'Santo Santo Santo',
    'Alabanza Eterna',
  ]);
  expect((await app.inject({ method: 'POST', url: '/api/v1/songs/import-batch', payload: { files: [] } })).statusCode).toBe(401);
  expect((await app.inject({ method: 'POST', url: '/api/v1/songs/import-batch', headers, payload: { files: [] } })).statusCode).toBe(400);

  const webId = (osisMilestoneImport.json().translation as { id: string }).id;
  const renameBibleRes = await app.inject({
    method: 'PATCH',
    url: `/api/v1/bible/translations/${webId}`,
    headers,
    payload: { name: 'World English Bible Updated', code: 'WEBU', language: 'en' },
  });
  expect(renameBibleRes.statusCode).toBe(200);
  expect(renameBibleRes.json().translation.name).toBe('World English Bible Updated');
  expect(renameBibleRes.json().translation.code).toBe('WEBU');

  // Upload PowerPoint (.pptx ZIP magic + ppt/slides/slide1.xml) and legacy .ppt (OLE2 magic)
  const pptxBytes = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from('ppt/slides/slide1.xml ppt/slides/slide2.xml'),
  ]);
  const pptxRes = await app.inject({
    method: 'POST',
    url: '/api/v1/media',
    headers,
    payload: {
      title: 'Annunci Domenica',
      fileName: 'annunci.pptx',
      dataBase64: pptxBytes.toString('base64'),
    },
  });
  expect(pptxRes.statusCode).toBe(201);
  expect(pptxRes.json().asset.mimeType).toBe(
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  );
  expect(pptxRes.json().asset.width).toBe(2);

  const pptBytes = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00, 0x00, 0x00]);
  const pptRes = await app.inject({
    method: 'POST',
    url: '/api/v1/media',
    headers,
    payload: {
      title: 'Presentazione Legacy',
      fileName: 'legacy.ppt',
      dataBase64: pptBytes.toString('base64'),
    },
  });
  expect(pptRes.statusCode).toBe(201);
  expect(pptRes.json().asset.mimeType).toBe('application/vnd.ms-powerpoint');

  // Cross-language Bible lookup: Italian reference on English Bible (John 3:16)
  const crossLangPassageRes = await app.inject({
    method: 'GET',
    url: `/api/v1/bible/translations/${encodeURIComponent(webId)}/passage?ref=${encodeURIComponent('Giovanni 3:16')}`,
    headers,
  });
  expect(crossLangPassageRes.statusCode).toBe(200);
  expect(crossLangPassageRes.json().passage.verses[0]?.text).toContain('For God so loved the world.');

  // Set logo image and verify state
  const setLogoRes = await app.inject({
    method: 'POST',
    url: '/api/v1/live/commands',
    headers,
    payload: {
      action: 'set_logo_image',
      logoImageUrl: '/api/v1/media/asset_1/file?workspaceId=ws_1',
    },
  });
  expect(setLogoRes.statusCode).toBe(200);
  expect(setLogoRes.json().state.logoImageUrl).toBe('/api/v1/media/asset_1/file?workspaceId=ws_1');

  const clearInvalidLogoRes = await app.inject({
    method: 'POST',
    url: '/api/v1/live/commands',
    headers,
    payload: {
      action: 'set_logo_image',
      logoImageUrl: 'https://evil.example/logo.png',
    },
  });
  expect(clearInvalidLogoRes.statusCode).toBe(200);
  expect(clearInvalidLogoRes.json().state.logoImageUrl).toBeNull();

  // Set countdown with appearance options
  const countdownRes = await app.inject({
    method: 'POST',
    url: '/api/v1/live/commands',
    headers,
    payload: {
      action: 'set_countdown',
      countdown: {
        command: 'start',
        durationSeconds: 180,
        label: 'Inizio',
        showOnMain: true,
        showOnStage: true,
        position: 'bottom-left',
        size: 'lg',
        format: 'hh_mm_ss',
        style: 'pill',
      },
    },
  });
  expect(countdownRes.statusCode).toBe(200);
  expect(countdownRes.json().state.countdown).toMatchObject({
    active: true,
    position: 'bottom-left',
    size: 'lg',
    format: 'hh_mm_ss',
    style: 'pill',
  });

  // Countdown without label should have empty label/subtitle and no "Countdown" prefix
  const untitledCd = countdownToScheduleItem({ durationSeconds: 120, label: '' });
  expect(untitledCd.title).toBe('02:00');
  expect(untitledCd.subtitle).toBe('');
  expect(untitledCd.countdownConfig?.label).toBe('');

  // clear_live preserves logoImageUrl
  const restoreLogoRes = await command({
    action: 'set_logo_image',
    logoImageUrl: '/api/v1/media/asset_1/file?workspaceId=ws_1',
  });
  expect(restoreLogoRes.statusCode).toBe(200);
  const clearedRes = await command({ action: 'clear_live' });
  expect(clearedRes.statusCode).toBe(200);
  expect(clearedRes.json().state.logoImageUrl).toBe('/api/v1/media/asset_1/file?workspaceId=ws_1');

  // Bible lookup: John vs Job disambiguation (e.g. abbrev "jo" for John alongside "job" for Job)
  const jobJohnBibleRes = await app.inject({
    method: 'POST',
    url: '/api/v1/bible/translations/import',
    headers,
    payload: {
      format: 'json',
      code: 'KJV',
      name: 'King James Version',
      language: 'en',
      content: JSON.stringify([
        {
          abbrev: 'job',
          name: 'Job',
          chapters: [['There was a man in the land of Uz, whose name was Job.']],
        },
        {
          abbrev: 'jo',
          name: 'John',
          chapters: {
            '1': { '1': 'In the beginning was the Word.' },
            '2': { '1': 'And the third day there was a marriage in Cana.' },
            '3': { '16': 'For God so loved the world.' },
          },
        },
      ]),
    },
  });
  expect(jobJohnBibleRes.statusCode).toBe(201);
  const kjvId = (jobJohnBibleRes.json().translation as { id: string }).id;

  const johnRes = await app.inject({
    method: 'GET',
    url: `/api/v1/bible/translations/${encodeURIComponent(kjvId)}/passage?ref=${encodeURIComponent('John 3:16')}`,
    headers,
  });
  expect(johnRes.statusCode).toBe(200);
  expect(johnRes.json().passage.bookName).toBe('John');

  const joRes = await app.inject({
    method: 'GET',
    url: `/api/v1/bible/translations/${encodeURIComponent(kjvId)}/passage?ref=${encodeURIComponent('Jo 3:16')}`,
    headers,
  });
  expect(joRes.statusCode).toBe(200);
  expect(joRes.json().passage.bookName).toBe('John');

  const gioKjvRes = await app.inject({
    method: 'GET',
    url: `/api/v1/bible/translations/${encodeURIComponent(kjvId)}/passage?ref=${encodeURIComponent('Giovanni 3:16')}`,
    headers,
  });
  expect(gioKjvRes.statusCode).toBe(200);
  expect(gioKjvRes.json().passage.bookName).toBe('John');

  const jobRes = await app.inject({
    method: 'GET',
    url: `/api/v1/bible/translations/${encodeURIComponent(kjvId)}/passage?ref=${encodeURIComponent('Job 1:1')}`,
    headers,
  });
  expect(jobRes.statusCode).toBe(200);
  expect(jobRes.json().passage.bookName).toBe('Job');

  const kjvBooksRes = await app.inject({
    method: 'GET',
    url: `/api/v1/bible/translations/${encodeURIComponent(kjvId)}/books`,
    headers,
  });
  expect(kjvBooksRes.statusCode).toBe(200);
  const johnSummary = kjvBooksRes
    .json()
    .books.find((b: { name: string }) => b.name === 'John');
  expect(johnSummary.aliases).toContain('giovanni');

  // Multi-translation passage formatting
  const multiPassageItem = biblePassageToScheduleItem(gioKjvRes.json().passage, {
    secondaryPassages: [
      {
        ...gioKjvRes.json().passage,
        translationId: 'tr_it',
        translationCode: 'NR06',
        translationName: 'Nuova Riveduta 2006',
        verses: [{ bookId: 'JO', bookName: 'Giovanni', chapter: 3, verse: 16, text: 'Poiché Dio ha tanto amato il mondo.' }],
      },
      {
        ...gioKjvRes.json().passage,
        translationId: 'tr_es',
        translationCode: 'RVR',
        translationName: 'Reina-Valera',
        verses: [{ bookId: 'JN', bookName: 'Juan', chapter: 3, verse: 16, text: 'Porque de tal manera amó Dios al mundo.' }],
      },
    ],
  });
  expect(multiPassageItem.customSecondaryBody).toContain('[NR06] 16 Poiché Dio ha tanto amato il mondo.');
  expect(multiPassageItem.customSecondaryBody).toContain('[RVR] 16 Porque de tal manera amó Dios al mundo.');

  // Per-song style, theme, and background video persistence + ScheduleItem propagation
  const styledSongRes = await app.inject({
    method: 'POST',
    url: '/api/v1/songs',
    headers,
    payload: {
      title: 'Canto con Sfondo',
      themeId: 'thm_custom_1',
      backgroundVideoId: 'med_vid_1',
      backgroundVideoUrl: '/api/v1/media/med_vid_1/file?workspaceId=ws_1',
      layout: {
        maxLinesPerSlide: 2,
        splitOnBlankLine: true,
        showSectionLabel: true,
        textAlign: 'left',
        fontSize: 'xl',
        uppercase: true,
      },
      sections: [{ type: 'chorus', label: 'Coro', lyrics: 'Alleluia\nSignore' }],
    },
  });
  expect(styledSongRes.statusCode).toBe(201);
  const createdSong = styledSongRes.json().song;
  expect(createdSong.themeId).toBe('thm_custom_1');
  expect(createdSong.backgroundVideoId).toBe('med_vid_1');
  expect(createdSong.backgroundVideoUrl).toBe('/api/v1/media/med_vid_1/file?workspaceId=ws_1');
  expect(createdSong.layout).toMatchObject({
    maxLinesPerSlide: 2,
    showSectionLabel: true,
    textAlign: 'left',
    fontSize: 'xl',
    uppercase: true,
  });
  const quickStyledItem = songToScheduleItem(createdSong);
  expect(quickStyledItem.themeId).toBe('thm_custom_1');
  expect(quickStyledItem.backgroundVideoUrl).toBe('/api/v1/media/med_vid_1/file?workspaceId=ws_1');
  expect(quickStyledItem.layout.uppercase).toBe(true);
});
