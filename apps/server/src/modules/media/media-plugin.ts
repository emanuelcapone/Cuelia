import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import {
  isImageFitMode,
  type ImageFitMode,
  type MediaStorage,
} from '../../../../../packages/contracts/src/index.js';
import type { AuthService } from '../auth/auth-service.js';
import { createAuthGuards } from '../auth/auth-plugin.js';
import type { MediaRepository } from './media-repository.js';
import { inspectMediaBuffer, MAX_MEDIA_BYTES } from './media-storage.js';

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 32 && code !== 127) out += value[i];
  }
  return out.trim().slice(0, maxLength);
}

function cleanFileName(value: unknown, fallbackExt: string): string {
  const base = cleanText(value, 120)
    .replace(/[/\\]/g, '_')
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .trim();
  return base || `media.${fallbackExt}`;
}

function cleanTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const tag = cleanText(item, 40);
    if (tag && !seen.has(tag.toLowerCase())) {
      seen.add(tag.toLowerCase());
      out.push(tag);
      if (out.length >= 16) break;
    }
  }
  return out;
}

function decodeBase64Media(raw: unknown): Uint8Array | null {
  if (typeof raw !== 'string') return null;
  let payload = raw.trim();
  const dataUrlPrefix = /^data:(image|video|application)\/[a-zA-Z0-9.+-]+;base64,/i;
  if (dataUrlPrefix.test(payload)) {
    payload = payload.replace(dataUrlPrefix, '');
  }
  // Rough base64 length cap (~1.37x raw limit)
  if (payload.length === 0 || payload.length > Math.ceil(MAX_MEDIA_BYTES * 1.4)) {
    return null;
  }
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(payload)) {
    return null;
  }
  const buf = Buffer.from(payload, 'base64');
  if (buf.length === 0 || buf.length > MAX_MEDIA_BYTES) {
    return null;
  }
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

export async function registerMediaPlugin(
  app: FastifyInstance,
  authService: AuthService,
  mediaRepo: MediaRepository,
  mediaStorage: MediaStorage,
) {
  const { requireAuth, requirePermission } = createAuthGuards(authService);

  async function resolveTargetWorkspace(
    ownWorkspaceId: string,
    requestedWorkspaceId?: string,
  ): Promise<string | null> {
    const accessible = await authService.userRepo.getAccessibleWorkspaceIds(ownWorkspaceId);
    const target = requestedWorkspaceId?.trim() || ownWorkspaceId;
    return accessible.includes(target) ? target : null;
  }

  app.get<{ Querystring: { workspaceId?: string; q?: string } }>(
    '/api/v1/media',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const targetWs = await resolveTargetWorkspace(
        request.cueliaSession!.user.workspaceId,
        request.query.workspaceId,
      );
      if (!targetWs) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }
      const assets = await mediaRepo.listByWorkspace(targetWs, request.query.q);
      return { workspaceId: targetWs, assets };
    },
  );

  app.post<{ Body: Record<string, unknown> }>(
    '/api/v1/media',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const requestedWs =
        typeof request.body?.workspaceId === 'string' ? request.body.workspaceId : undefined;
      const targetWs = await resolveTargetWorkspace(
        request.cueliaSession!.user.workspaceId,
        requestedWs,
      );
      if (!targetWs) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }

      const bytes = decodeBase64Media(request.body?.dataBase64);
      if (!bytes) {
        return reply.code(400).send({
          error: 'INVALID_IMAGE_DATA',
          message: 'Media payload must be valid base64 up to 24 MB.',
        });
      }

      const rawFileName = typeof request.body?.fileName === 'string' ? request.body.fileName : '';
      const inspected = inspectMediaBuffer(bytes, rawFileName);
      if (!inspected) {
        return reply.code(400).send({
          error: 'UNSUPPORTED_IMAGE_FORMAT',
          message:
            'Only PNG, JPEG, WebP, GIF images, MP4, WebM videos, PDF and PowerPoint/ODP presentations are supported.',
        });
      }

      const fileName = cleanFileName(request.body?.fileName, inspected.extension);
      const fallbackTitle =
        fileName.replace(/\.[^.]+$/, '') || (inspected.isVideo ? 'Video' : 'Immagine');
      const title = cleanText(request.body?.title, 120) || fallbackTitle;
      const fitMode: ImageFitMode = isImageFitMode(request.body?.fitMode)
        ? request.body.fitMode
        : inspected.isVideo
          ? 'cover'
          : 'contain';
      const tags = cleanTags(request.body?.tags);
      const storageKey = `${randomUUID()}.${inspected.extension}`;

      await mediaStorage.write(storageKey, bytes);
      const created = await mediaRepo.create({
        workspaceId: targetWs,
        createdByUserId: request.cueliaSession!.user.id,
        title,
        fileName,
        storageKey,
        mimeType: inspected.mimeType,
        sizeBytes: bytes.length,
        width: inspected.width,
        height: inspected.height,
        fitMode,
        tags,
      });

      const publicAsset = {
        id: created.id,
        workspaceId: created.workspaceId,
        title: created.title,
        fileName: created.fileName,
        mimeType: created.mimeType,
        sizeBytes: created.sizeBytes,
        width: created.width,
        height: created.height,
        fitMode: created.fitMode,
        tags: created.tags,
        url: created.url,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      };
      return reply.code(201).send({ asset: publicAsset });
    },
  );

  app.patch<{ Params: { id: string }; Body: Record<string, unknown> }>(
    '/api/v1/media/:id',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const existing = await mediaRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'MEDIA_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'MEDIA_NOT_FOUND' });
      }

      const nextTitle =
        request.body?.title !== undefined ? cleanText(request.body.title, 120) : undefined;
      if (nextTitle !== undefined && nextTitle.length === 0) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', message: 'Title cannot be empty.' });
      }
      const nextFitMode =
        request.body?.fitMode !== undefined && isImageFitMode(request.body.fitMode)
          ? request.body.fitMode
          : undefined;
      const nextTags =
        request.body?.tags !== undefined ? cleanTags(request.body.tags) : undefined;

      const updated = await mediaRepo.update({
        id: existing.id,
        title: nextTitle,
        fitMode: nextFitMode,
        tags: nextTags,
      });
      if (!updated) {
        return reply.code(404).send({ error: 'MEDIA_NOT_FOUND' });
      }
      const publicAsset = {
        id: updated.id,
        workspaceId: updated.workspaceId,
        title: updated.title,
        fileName: updated.fileName,
        mimeType: updated.mimeType,
        sizeBytes: updated.sizeBytes,
        width: updated.width,
        height: updated.height,
        fitMode: updated.fitMode,
        tags: updated.tags,
        url: updated.url,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      };
      return { asset: publicAsset };
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/v1/media/:id',
    { preHandler: [requirePermission('library:write')] },
    async (request, reply) => {
      const existing = await mediaRepo.findById(request.params.id);
      if (!existing) {
        return reply.code(404).send({ error: 'MEDIA_NOT_FOUND' });
      }
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(existing.workspaceId)) {
        return reply.code(404).send({ error: 'MEDIA_NOT_FOUND' });
      }

      const deleted = await mediaRepo.delete(existing.id);
      if (deleted && mediaStorage.remove) {
        await mediaStorage.remove(deleted.storageKey);
      }
      return reply.code(204).send();
    },
  );

  // Serves verified raster image or video bytes to authenticated users OR displays bound to the exact workspaceId.
  app.get<{ Params: { id: string }; Querystring: { workspaceId?: string } }>(
    '/api/v1/media/:id/file',
    async (request, reply) => {
      const record = await mediaRepo.findById(request.params.id);
      if (!record) {
        return reply.code(404).send({ error: 'MEDIA_NOT_FOUND' });
      }

      const queryWs = request.query.workspaceId?.trim() ?? '';
      let authorized = queryWs.length > 0 && queryWs === record.workspaceId;

      if (!authorized) {
        const headers = new Headers();
        if (typeof request.headers.cookie === 'string') headers.set('cookie', request.headers.cookie);
        if (typeof request.headers.authorization === 'string') {
          headers.set('authorization', request.headers.authorization);
        }
        const session = await authService.getSessionFromHeaders(headers);
        if (session) {
          const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
            session.user.workspaceId,
          );
          authorized = accessible.includes(record.workspaceId);
        }
      }

      if (!authorized) {
        return reply.code(404).send({ error: 'MEDIA_NOT_FOUND' });
      }

      try {
        const bytes = await mediaStorage.read(record.storageKey);
        const total = bytes.length;
        const rangeHeader = request.headers.range;

        if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
          if (match) {
            const startStr = match[1] ?? '';
            const endStr = match[2] ?? '';
            const start = startStr ? Number.parseInt(startStr, 10) : 0;
            const end = endStr ? Math.min(total - 1, Number.parseInt(endStr, 10)) : total - 1;
            if (
              Number.isFinite(start) &&
              Number.isFinite(end) &&
              start >= 0 &&
              start <= end &&
              start < total
            ) {
              const chunk = bytes.subarray(start, end + 1);
              return reply
                .code(206)
                .header('Content-Type', record.mimeType)
                .header('Accept-Ranges', 'bytes')
                .header('Content-Range', `bytes ${start}-${end}/${total}`)
                .header('Content-Length', String(chunk.byteLength))
                .header('X-Content-Type-Options', 'nosniff')
                .header('Cache-Control', 'private, max-age=3600')
                .send(Buffer.from(chunk));
            }
          }
        }

        return reply
          .header('Content-Type', record.mimeType)
          .header('Accept-Ranges', 'bytes')
          .header('Content-Length', String(total))
          .header('X-Content-Type-Options', 'nosniff')
          .header('Cache-Control', 'private, max-age=3600')
          .send(Buffer.from(bytes));
      } catch {
        return reply.code(404).send({ error: 'MEDIA_BLOB_NOT_FOUND' });
      }
    },
  );
}
