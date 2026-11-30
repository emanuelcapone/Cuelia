import type { FastifyInstance } from 'fastify';
import type { SongImportFormat } from '../../../../../packages/contracts/src/index.js';
import type { AuthService } from '../auth/auth-service.js';
import { createAuthGuards } from '../auth/auth-plugin.js';
import {
  deriveSongTitleFromFilename,
  parseImportedSongs,
  validateSongInput,
} from './song-parser.js';
import type { SongRepository } from './song-repository.js';

const VALID_IMPORT_FORMATS = new Set<SongImportFormat>([
  'auto',
  'openlyrics_xml',
  'chordpro',
  'json',
]);

export async function registerSongsPlugin(
  app: FastifyInstance,
  authService: AuthService,
  songRepo: SongRepository,
) {
  const { requireAuth, requirePermission } = createAuthGuards(authService);

  async function resolveAuthorizedWorkspace(
    ownWorkspaceId: string,
    requestedWorkspaceId?: string,
  ): Promise<string | null> {
    const target = requestedWorkspaceId?.trim() || ownWorkspaceId;
    const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
    return accessible.includes(target) ? target : null;
  }

  app.get<{
    Querystring: {
      workspaceId?: string;
      q?: string;
      tag?: string;
      language?: string;
      includeArchived?: string;
    };
  }>('/api/v1/songs', { preHandler: [requireAuth] }, async (request, reply) => {
    const workspaceId = await resolveAuthorizedWorkspace(
      request.cueliaSession!.user.workspaceId,
      request.query.workspaceId,
    );
    if (!workspaceId) {
      return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
    }

    const [songs, tags] = await Promise.all([
      songRepo.listSongs({
        workspaceId,
        query: request.query.q,
        tag: request.query.tag,
        language: request.query.language,
        includeArchived: request.query.includeArchived === 'true',
      }),
      songRepo.listDistinctTags(workspaceId),
    ]);

    return { workspaceId, songs, tags };
  });

  app.get<{ Params: { id: string } }>(
    '/api/v1/songs/:id',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const existing = await songRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'SONG_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'SONG_NOT_FOUND' });
      }
      return { song: existing };
    },
  );

  app.post(
    '/api/v1/songs',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      const workspaceId = await resolveAuthorizedWorkspace(
        request.cueliaSession!.user.workspaceId,
        typeof body.workspaceId === 'string' ? body.workspaceId : undefined,
      );
      if (!workspaceId) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }

      const validation = validateSongInput(body);
      if (!validation.ok) {
        return reply.code(400).send({ error: 'INVALID_SONG', message: validation.message });
      }

      const created = await songRepo.createSong({
        workspaceId,
        createdByUserId: request.cueliaSession!.user.id,
        data: validation.data,
      });

      return reply.code(201).send({ song: created });
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/api/v1/songs/:id',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const existing = await songRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'SONG_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'SONG_NOT_FOUND' });
      }

      const body = (request.body ?? {}) as Record<string, unknown>;
      const validation = validateSongInput(body);
      if (!validation.ok) {
        return reply.code(400).send({ error: 'INVALID_SONG', message: validation.message });
      }

      const expectedVersion =
        typeof body.expectedVersion === 'number' && Number.isInteger(body.expectedVersion)
          ? body.expectedVersion
          : undefined;

      const updated = await songRepo.updateSong({
        id: existing.id,
        data: validation.data,
        expectedVersion,
      });

      if (!updated.ok) {
        if (updated.code === 'VERSION_CONFLICT') {
          return reply.code(409).send({
            error: 'VERSION_CONFLICT',
            message: 'The song was modified by another session. Reload before saving.',
          });
        }
        return reply.code(404).send({ error: 'SONG_NOT_FOUND' });
      }

      return { song: updated.song };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/api/v1/songs/:id/duplicate',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const existing = await songRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'SONG_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'SONG_NOT_FOUND' });
      }

      const copySuffix = request.cueliaSession!.user.locale === 'en' ? 'Copy' : 'Copia';
      const duplicated = await songRepo.duplicateSong({
        id: existing.id,
        createdByUserId: request.cueliaSession!.user.id,
        copySuffix,
      });

      if (!duplicated) {
        return reply.code(404).send({ error: 'SONG_NOT_FOUND' });
      }
      return reply.code(201).send({ song: duplicated });
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/api/v1/songs/:id/archive',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const existing = await songRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'SONG_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'SONG_NOT_FOUND' });
      }

      const body = (request.body ?? {}) as Record<string, unknown>;
      if (typeof body.archived !== 'boolean') {
        return reply.code(400).send({ error: 'INVALID_INPUT' });
      }

      const updated = await songRepo.setArchived(existing.id, body.archived);
      return { song: updated };
    },
  );

  app.post(
    '/api/v1/songs/import',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      const workspaceId = await resolveAuthorizedWorkspace(
        request.cueliaSession!.user.workspaceId,
        typeof body.workspaceId === 'string' ? body.workspaceId : undefined,
      );
      if (!workspaceId) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }

      const rawFormat =
        typeof body.format === 'string' && VALID_IMPORT_FORMATS.has(body.format as SongImportFormat)
          ? (body.format as SongImportFormat)
          : 'auto';
      const content = typeof body.content === 'string' ? body.content : '';
      const defaultTitle =
        typeof body.defaultTitle === 'string'
          ? body.defaultTitle.trim()
          : typeof body.filename === 'string'
            ? deriveSongTitleFromFilename(body.filename)
            : undefined;

      const parsed = parseImportedSongs(content, rawFormat, defaultTitle);
      if (!parsed.ok) {
        return reply.code(400).send({ error: 'IMPORT_FAILED', message: parsed.message });
      }

      const imported = [];
      for (const songData of parsed.songs) {
        const created = await songRepo.createSong({
          workspaceId,
          createdByUserId: request.cueliaSession!.user.id,
          data: songData,
        });
        imported.push(created);
      }

      return reply.code(201).send({ importedCount: imported.length, songs: imported });
    },
  );

  app.post(
    '/api/v1/songs/import-batch',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      const workspaceId = await resolveAuthorizedWorkspace(
        request.cueliaSession!.user.workspaceId,
        typeof body.workspaceId === 'string' ? body.workspaceId : undefined,
      );
      if (!workspaceId) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }

      const rawFormat =
        typeof body.format === 'string' && VALID_IMPORT_FORMATS.has(body.format as SongImportFormat)
          ? (body.format as SongImportFormat)
          : 'auto';

      if (!Array.isArray(body.files) || body.files.length === 0 || body.files.length > 100) {
        return reply.code(400).send({ error: 'INVALID_BATCH_FILES' });
      }

      const imported = [];
      const failedFiles: Array<{ filename: string; message: string }> = [];

      for (const entry of body.files) {
        if (!entry || typeof entry !== 'object') {
          failedFiles.push({ filename: 'unknown', message: 'Invalid file entry.' });
          continue;
        }
        const fileObj = entry as Record<string, unknown>;
        const filename = typeof fileObj.filename === 'string' ? fileObj.filename.trim() : '';
        const content = typeof fileObj.content === 'string' ? fileObj.content : '';
        const defaultTitle = filename ? deriveSongTitleFromFilename(filename) : undefined;
        const parsed = parseImportedSongs(content, rawFormat, defaultTitle);
        if (!parsed.ok) {
          failedFiles.push({ filename: filename || 'unknown', message: parsed.message });
          continue;
        }
        for (const songData of parsed.songs) {
          const created = await songRepo.createSong({
            workspaceId,
            createdByUserId: request.cueliaSession!.user.id,
            data: songData,
          });
          imported.push(created);
        }
      }

      if (imported.length === 0) {
        return reply.code(400).send({
          error: 'IMPORT_FAILED',
          message: failedFiles[0]?.message ?? 'No valid songs found.',
          failedFiles,
        });
      }

      return reply.code(201).send({
        importedCount: imported.length,
        songs: imported,
        failedFiles,
      });
    },
  );
}
