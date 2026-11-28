import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Server } from 'socket.io';
import { createDatabase } from './db/client.js';
import { createAuthService, type AuthService } from './modules/auth/auth-service.js';
import { registerAuthPlugin } from './modules/auth/auth-plugin.js';
import { createSongRepository } from './modules/songs/song-repository.js';
import { registerSongsPlugin } from './modules/songs/songs-plugin.js';
import { createScheduleRepository } from './modules/schedules/schedule-repository.js';
import { registerSchedulesPlugin } from './modules/schedules/schedules-plugin.js';
import { createMediaStorage } from './modules/media/media-storage.js';
import { createMediaRepository } from './modules/media/media-repository.js';
import { registerMediaPlugin } from './modules/media/media-plugin.js';
import { createThemeRepository } from './modules/themes/theme-repository.js';
import { registerThemesPlugin } from './modules/themes/themes-plugin.js';
import { createBibleRepository } from './modules/bible/bible-repository.js';
import { registerBiblePlugin } from './modules/bible/bible-plugin.js';
import { LiveHub } from './modules/live/live-hub.js';
import {
  createLiveStateRepository,
  type LiveStateRepository,
} from './modules/live/live-state-repository.js';
import { createLiveCommandService } from './modules/live/live-command-service.js';
import { attachLiveSocketHandlers, registerLivePlugin } from './modules/live/live-plugin.js';
import { registerBackupPlugin } from './modules/backup/backup-plugin.js';
import { registerAutomationPlugin } from './modules/automation/automation-plugin.js';

export interface BuildAppOptions {
  logger?: boolean;
  webRoot?: string;
  databaseUrl?: string;
  authSecret?: string;
  authBaseUrl?: string;
  mediaDir?: string;
  autoMigrate?: boolean;
  authService?: AuthService;
  liveStateRepo?: LiveStateRepository;
}

export async function buildApp({
  logger = true,
  webRoot = resolve('dist/web'),
  databaseUrl = process.env.DATABASE_URL,
  authSecret = process.env.BETTER_AUTH_SECRET,
  authBaseUrl = process.env.BETTER_AUTH_URL,
  mediaDir =
    process.env.MEDIA_DIR ??
    process.env.MEDIA_ROOT ??
    (process.env.DATABASE_URL ? resolve('data/media') : ''),
  autoMigrate = process.env.CUELIA_AUTO_MIGRATE !== 'false',
  authService: providedAuthService,
  liveStateRepo: providedLiveStateRepo,
}: BuildAppOptions = {}) {
  const app = Fastify({
    bodyLimit: 36 * 1024 * 1024,
    logger: logger
      ? {
          level: process.env.LOG_LEVEL ?? 'info',
          redact: ['req.headers.authorization', 'req.headers.cookie'],
        }
      : false,
  });

  const database = databaseUrl ? createDatabase(databaseUrl) : null;
  if (database && autoMigrate) {
    try {
      const migrated = await database.runMigrations();
      if (migrated && logger) {
        app.log.info('PostgreSQL Drizzle migrations verified/applied.');
      }
    } catch (error) {
      await database.close();
      throw error;
    }
  }
  const authService =
    providedAuthService ??
    createAuthService({
      db: database?.db,
      secret: authSecret,
      baseURL: authBaseUrl,
    });
  const songRepo = createSongRepository(database?.db);
  const scheduleRepo = createScheduleRepository(database?.db);
  const mediaStorage = createMediaStorage(mediaDir);
  const mediaRepo = createMediaRepository(database?.db);
  const themeRepo = createThemeRepository(database?.db);
  const bibleRepo = createBibleRepository(database?.db);
  const liveStateRepo = providedLiveStateRepo ?? createLiveStateRepository(database?.db);
  const liveHub = new LiveHub();
  try {
    const persistedLiveStates = await liveStateRepo.listAll();
    liveHub.hydrateStates(persistedLiveStates);
  } catch (error) {
    if (logger) {
      app.log.warn({ err: error }, 'Unable to hydrate initial live state; starting with clean live hub.');
    }
  }

  if (authService.usesEphemeralSecret && logger) {
    app.log.warn(
      'BETTER_AUTH_SECRET is not set (or shorter than 32 chars): using an ephemeral in-memory secret.',
    );
  }
  if (!database && logger) {
    app.log.warn(
      'DATABASE_URL is not set: running auth and song stores in memory (configure PostgreSQL for persistent storage).',
    );
  }

  app.get('/health/live', async () => ({ status: 'ok' }));

  app.get('/health/ready', async (_request, reply) => {
    if (!database) {
      return { status: 'ok', database: 'memory' };
    }
    try {
      await database.checkReady();
      return { status: 'ok', database: 'ready' };
    } catch {
      return reply.code(503).send({ status: 'degraded', database: 'unavailable' });
    }
  });

  app.get('/api/v1/info', async () => ({
    name: 'Cuelia',
    stage: 'mvp',
    releaseTag: process.env.CUELIA_RELEASE ?? 'development',
    deploymentId: process.env.CUELIA_DEPLOYMENT ?? 'local',
  }));

  let ioInstance: Server | null = null;
  const liveCommands = createLiveCommandService(authService, liveHub, themeRepo, liveStateRepo, () => ioInstance);

  await registerAuthPlugin(app, authService);
  await registerSongsPlugin(app, authService, songRepo);
  await registerSchedulesPlugin(app, authService, scheduleRepo);
  await registerMediaPlugin(app, authService, mediaRepo, mediaStorage);
  await registerThemesPlugin(app, authService, themeRepo, mediaRepo);
  await registerBiblePlugin(app, authService, bibleRepo);
  await registerLivePlugin(app, authService, liveHub, liveCommands);
  await registerAutomationPlugin(app, authService, liveCommands);
  await registerBackupPlugin(app, authService, { songRepo, scheduleRepo, themeRepo });

  const io = new Server(app.server, {
    transports: ['websocket'],
    serveClient: false,
  });
  ioInstance = io;

  attachLiveSocketHandlers(io, authService, liveHub, liveCommands);

  app.addHook('onClose', async () => {
    await new Promise<void>((done) => io.close(() => done()));
    if (database) {
      await database.close();
    }
  });

  if (existsSync(webRoot)) {
    await app.register(fastifyStatic, { root: webRoot });
    app.setNotFoundHandler((request, reply) => {
      if (
        request.method === 'GET' &&
        !request.url.startsWith('/api/') &&
        !request.url.startsWith('/health/') &&
        !request.url.startsWith('/socket.io') &&
        !request.url.includes('.')
      ) {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({ error: 'Not Found' });
    });
  }

  return app;
}
