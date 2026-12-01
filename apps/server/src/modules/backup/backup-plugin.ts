import type { FastifyInstance } from 'fastify';
import type {
  WorkspaceBackupBundle,
  WorkspaceBackupRestoreResult,
} from '../../../../../packages/contracts/src/index.js';
import type { AuthService } from '../auth/auth-service.js';
import { createAuthGuards } from '../auth/auth-plugin.js';
import type { ScheduleRepository } from '../schedules/schedule-repository.js';
import { validateScheduleInput } from '../schedules/schedule-validator.js';
import { validateSongInput } from '../songs/song-parser.js';
import type { SongRepository } from '../songs/song-repository.js';
import type { ThemeRepository } from '../themes/theme-repository.js';
import { validateThemeInput } from '../themes/theme-validator.js';

const MAX_RESTORE_SONGS = 500;
const MAX_RESTORE_SCHEDULES = 200;
const MAX_RESTORE_THEMES = 100;

export async function registerBackupPlugin(
  app: FastifyInstance,
  authService: AuthService,
  repos: {
    songRepo: SongRepository;
    scheduleRepo: ScheduleRepository;
    themeRepo: ThemeRepository;
  },
) {
  const { requirePermission } = createAuthGuards(authService);

  app.get<{ Params: { id: string } }>(
    '/api/v1/workspaces/:id/backup',
    { preHandler: [requirePermission('users:manage')] },
    async (request, reply) => {
      const targetWs = request.params.id.trim();
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(targetWs)) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }

      const workspace = await authService.userRepo.findWorkspaceById(targetWs);
      if (!workspace) {
        return reply.code(404).send({ error: 'WORKSPACE_NOT_FOUND' });
      }

      const [songs, schedules, themes] = await Promise.all([
        repos.songRepo.listSongs({ workspaceId: targetWs, includeArchived: true }),
        repos.scheduleRepo.listSchedules({ workspaceId: targetWs, includeArchived: true }),
        repos.themeRepo.listByWorkspace(targetWs),
      ]);

      const backup: WorkspaceBackupBundle = {
        format: 'cuelia-workspace-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        workspace: {
          name: workspace.name,
          defaultTheme: workspace.defaultTheme,
          allowRemoteControl: workspace.allowRemoteControl,
          stageViewEnabled: workspace.stageViewEnabled,
          sessionNote: workspace.sessionNote,
        },
        songs: songs.map((s) => ({
          title: s.title,
          author: s.author,
          language: s.language,
          musicalKey: s.musicalKey,
          copyright: s.copyright,
          ccliNumber: s.ccliNumber,
          notes: s.notes,
          tags: s.tags,
          sections: s.sections,
          defaultOrder: s.defaultOrder,
          layout: s.layout,
        })),
        schedules: schedules.map((sch) => ({
          title: sch.title,
          serviceDate: sch.serviceDate,
          notes: sch.notes,
          items: sch.items.map((item) => ({
            ...item,
            // Strip workspace-bound media/theme IDs so backups stay portable and safe across workspaces.
            themeId: null,
            mediaId: item.kind === 'image' ? null : item.mediaId,
            mediaUrl: item.kind === 'image' ? null : item.mediaUrl,
          })),
        })),
        themes: themes.map((th) => ({
          name: th.name,
          isDefault: th.isDefault,
          mainStyle: {
            ...th.mainStyle,
            backgroundImageId: null,
            backgroundImageUrl: null,
            backgroundType:
              th.mainStyle.backgroundType === 'image' || th.mainStyle.backgroundType === 'video'
                ? 'solid'
                : th.mainStyle.backgroundType,
          },
          stageStyle: {
            ...th.stageStyle,
            backgroundImageId: null,
            backgroundImageUrl: null,
            backgroundType:
              th.stageStyle.backgroundType === 'image' || th.stageStyle.backgroundType === 'video'
                ? 'solid'
                : th.stageStyle.backgroundType,
          },
        })),
      };

      return { backup };
    },
  );

  app.post<{ Params: { id: string }; Body: Record<string, unknown> }>(
    '/api/v1/workspaces/:id/backup/restore',
    { preHandler: [requirePermission('users:manage')] },
    async (request, reply) => {
      const targetWs = request.params.id.trim();
      const accessible = await authService.userRepo.getAccessibleWorkspaceIds(
        request.cueliaSession!.user.workspaceId,
      );
      if (!accessible.includes(targetWs)) {
        return reply.code(403).send({ error: 'FORBIDDEN_WORKSPACE' });
      }

      const rawBody = request.body;
      const candidate =
        rawBody && typeof rawBody === 'object' && 'backup' in rawBody && rawBody.backup
          ? (rawBody.backup as Record<string, unknown>)
          : rawBody;

      if (
        !candidate ||
        typeof candidate !== 'object' ||
        candidate.format !== 'cuelia-workspace-backup' ||
        candidate.version !== 1
      ) {
        return reply.code(400).send({
          error: 'INVALID_BACKUP',
          message: 'Unsupported or malformed Cuelia backup file.',
        });
      }

      const userId = request.cueliaSession!.user.id;
      let updatedSettings = false;
      let restoredSongs = 0;
      let restoredSchedules = 0;
      let restoredThemes = 0;

      if (candidate.workspace && typeof candidate.workspace === 'object') {
        const ws = candidate.workspace as Record<string, unknown>;
        const patch: {
          defaultTheme?: 'dark' | 'light';
          allowRemoteControl?: boolean;
          stageViewEnabled?: boolean;
          sessionNote?: string;
        } = {};
        if (ws.defaultTheme === 'dark' || ws.defaultTheme === 'light') {
          patch.defaultTheme = ws.defaultTheme;
        }
        if (typeof ws.allowRemoteControl === 'boolean') {
          patch.allowRemoteControl = ws.allowRemoteControl;
        }
        if (typeof ws.stageViewEnabled === 'boolean') {
          patch.stageViewEnabled = ws.stageViewEnabled;
        }
        if (typeof ws.sessionNote === 'string') {
          patch.sessionNote = ws.sessionNote.trim().slice(0, 1000);
        }
        if (Object.keys(patch).length > 0) {
          await authService.userRepo.updateWorkspaceConfig(targetWs, patch);
          updatedSettings = true;
        }
      }

      const rawSongs = Array.isArray(candidate.songs)
        ? candidate.songs.slice(0, MAX_RESTORE_SONGS)
        : [];
      for (const rawSong of rawSongs) {
        const validated = validateSongInput(rawSong);
        if (validated.ok) {
          await repos.songRepo.createSong({
            workspaceId: targetWs,
            createdByUserId: userId,
            data: validated.data,
          });
          restoredSongs += 1;
        }
      }

      const rawSchedules = Array.isArray(candidate.schedules)
        ? candidate.schedules.slice(0, MAX_RESTORE_SCHEDULES)
        : [];
      for (const rawSchedule of rawSchedules) {
        const validated = validateScheduleInput(rawSchedule);
        if (validated.ok) {
          // Enforce safe workspace boundary: strip any foreign themeId/mediaId/mediaUrl references.
          const sanitizedItems = validated.data.items.map((item) => ({
            ...item,
            themeId: null,
            mediaId: null,
            mediaUrl: null,
          }));
          await repos.scheduleRepo.createSchedule({
            workspaceId: targetWs,
            createdByUserId: userId,
            data: { ...validated.data, items: sanitizedItems },
          });
          restoredSchedules += 1;
        }
      }

      const rawThemes = Array.isArray(candidate.themes)
        ? candidate.themes.slice(0, MAX_RESTORE_THEMES)
        : [];
      for (const rawTheme of rawThemes) {
        const validated = validateThemeInput(rawTheme);
        if (validated.ok) {
          // Strip image background references on restore so themes never reference foreign workspaces.
          const cleanMain = {
            ...validated.data.mainStyle,
            backgroundImageId: null,
            backgroundImageUrl: null,
            backgroundType:
              validated.data.mainStyle.backgroundType === 'image'
                ? ('solid' as const)
                : validated.data.mainStyle.backgroundType,
          };
          const cleanStage = {
            ...validated.data.stageStyle,
            backgroundImageId: null,
            backgroundImageUrl: null,
            backgroundType:
              validated.data.stageStyle.backgroundType === 'image'
                ? ('solid' as const)
                : validated.data.stageStyle.backgroundType,
          };
          await repos.themeRepo.create({
            workspaceId: targetWs,
            createdByUserId: userId,
            data: {
              ...validated.data,
              mainStyle: cleanMain,
              stageStyle: cleanStage,
            },
          });
          restoredThemes += 1;
        }
      }

      const result: WorkspaceBackupRestoreResult = {
        restoredSongs,
        restoredSchedules,
        restoredThemes,
        updatedSettings,
      };
      return reply.code(200).send({ result });
    },
  );
}
