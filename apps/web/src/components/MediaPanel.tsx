import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Socket } from 'socket.io-client';
import {
  IMAGE_FIT_MODES,
  isPresentationMimeType,
  mediaAssetToScheduleItem,
  type ImageFitMode,
  type LiveCommandAck,
  type LiveCommandPayload,
  type LiveStateSnapshot,
  type MediaAsset,
  type Schedule,
} from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import { FileDropZone } from './FileDropZone';
import { apiFetch } from '../lib/auth-api';
import {
  deleteMediaAsset,
  listMediaAssets,
  updateMediaAsset,
  uploadMediaAsset,
} from '../lib/media-api';
import { listSchedules, updateSchedule } from '../lib/schedules-api';

interface MediaPanelProps {
  t: Messages;
  workspaceId: string;
  canWrite: boolean;
  canWriteSchedule: boolean;
  canControlLive: boolean;
  socket: Socket | null;
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('FILE_READ_ERROR'));
    reader.readAsDataURL(file);
  });
}

const FIT_CLASSES: Record<ImageFitMode, string> = {
  contain: 'object-contain',
  cover: 'object-cover',
  fill: 'object-fill',
};

export function MediaPanel({
  t,
  workspaceId,
  canWrite,
  canWriteSchedule,
  canControlLive,
  socket,
}: MediaPanelProps) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [targetScheduleId, setTargetScheduleId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Upload form state
  const [title, setTitle] = useState('');
  const [fitMode, setFitMode] = useState<ImageFitMode>('contain');
  const [tagsText, setTagsText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [activeLogoImageUrl, setActiveLogoImageUrl] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mediaList, schRes, liveRes] = await Promise.all([
        listMediaAssets(workspaceId, searchQuery),
        listSchedules({ workspaceId, includeArchived: false }),
        apiFetch<{ state: LiveStateSnapshot }>(
          `/api/v1/live/state?workspaceId=${encodeURIComponent(workspaceId)}`,
        ).catch(() => null),
      ]);
      setAssets(mediaList);
      setSchedules(schRes.schedules);
      setActiveLogoImageUrl(liveRes?.data?.state?.logoImageUrl ?? null);
      setTargetScheduleId((prev) =>
        prev && schRes.schedules.some((s) => s.id === prev) ? prev : (schRes.schedules[0]?.id ?? ''),
      );
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    } finally {
      setLoading(false);
    }
  }, [workspaceId, searchQuery, t.genericError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!socket) return;
    function onLiveState(snapshot: LiveStateSnapshot) {
      if (snapshot.workspaceId === workspaceId) {
        setActiveLogoImageUrl(snapshot.logoImageUrl ?? null);
      }
    }
    socket.on('live:state', onLiveState);
    return () => {
      socket.off('live:state', onLiveState);
    };
  }, [socket, workspaceId]);

  async function uploadSingleFile(file: File, customTitle?: string) {
    const dataBase64 = await readFileAsDataUrl(file);
    const tags = tagsText
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    return uploadMediaAsset({
      workspaceId,
      title: (customTitle ?? '').trim() || file.name.replace(/\.[^.]+$/, ''),
      fileName: file.name,
      dataBase64,
      fitMode,
      tags,
    });
  }

  function applySelectedFile(file: File | null) {
    setSelectedFile(file);
    if (file && !title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    applySelectedFile(event.target.files?.[0] ?? null);
  }

  async function handleDroppedFiles(files: File[]) {
    if (!canWrite || files.length === 0) return;
    if (files.length === 1) {
      applySelectedFile(files[0]!);
      return;
    }
    setUploading(true);
    setFeedback(null);
    try {
      const createdList: MediaAsset[] = [];
      for (const file of files) {
        createdList.push(await uploadSingleFile(file));
      }
      setAssets((prev) => [...createdList.reverse(), ...prev]);
      setFeedback({ kind: 'ok', text: t.mediaUploadedFeedback });
    } catch {
      setFeedback({ kind: 'error', text: t.mediaUploadError });
    } finally {
      setUploading(false);
    }
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || !selectedFile) return;
    setUploading(true);
    setFeedback(null);
    try {
      const created = await uploadSingleFile(selectedFile, title);
      setAssets((prev) => [created, ...prev]);
      setTitle('');
      setTagsText('');
      setSelectedFile(null);
      setFeedback({ kind: 'ok', text: t.mediaUploadedFeedback });
    } catch {
      setFeedback({ kind: 'error', text: t.mediaUploadError });
    } finally {
      setUploading(false);
    }
  }

  async function handleFitModeUpdate(asset: MediaAsset, nextFit: ImageFitMode) {
    if (!canWrite) return;
    try {
      const updated = await updateMediaAsset(asset.id, { fitMode: nextFit });
      setAssets((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  async function handleDelete(asset: MediaAsset) {
    if (!canWrite) return;
    setFeedback(null);
    try {
      await deleteMediaAsset(asset.id);
      setAssets((prev) => prev.filter((item) => item.id !== asset.id));
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  function handleSendLive(asset: MediaAsset) {
    if (!canControlLive || !socket) return;
    setFeedback(null);
    const item = mediaAssetToScheduleItem(asset);
    socket.emit(
      'live:command',
      {
        workspaceId,
        action: 'go_live',
        item,
        slideIndex: 0,
      } satisfies LiveCommandPayload,
      (ack: LiveCommandAck) => {
        if (ack?.ok) {
          setFeedback({ kind: 'ok', text: t.mediaSentLiveFeedback });
        } else {
          setFeedback({ kind: 'error', text: t.genericError });
        }
      },
    );
  }

  async function handleAddToSchedule(asset: MediaAsset) {
    if (!canWriteSchedule || !targetScheduleId) return;
    const schedule = schedules.find((s) => s.id === targetScheduleId);
    if (!schedule) return;
    setFeedback(null);
    try {
      const item = mediaAssetToScheduleItem(asset, {
        itemId: `img_${Math.random().toString(36).slice(2, 10)}`,
      });
      const updated = await updateSchedule(
        schedule.id,
        {
          title: schedule.title,
          serviceDate: schedule.serviceDate,
          notes: schedule.notes,
          items: [...schedule.items, item],
        },
        schedule.version,
      );
      setSchedules((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setFeedback({ kind: 'ok', text: t.mediaAddedToScheduleFeedback });
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  async function handleSetAsLogo(asset: MediaAsset) {
    if (!canControlLive) return;
    const clearing = activeLogoImageUrl === asset.url;
    setFeedback(null);
    try {
      const res = await apiFetch<{ state: LiveStateSnapshot }>('/api/v1/live/commands', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId,
          action: 'set_logo_image',
          logoImageUrl: clearing ? null : asset.url,
        }),
      });
      setActiveLogoImageUrl(res.data.state?.logoImageUrl ?? (clearing ? null : asset.url));
      setFeedback({
        kind: 'ok',
        text: clearing ? t.mediaLogoClearedFeedback : t.mediaSetAsLogoFeedback,
      });
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  return (
    <div className="space-y-6">
      {!canWrite && (
        <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          {t.mediaReadOnlyNotice}
        </p>
      )}

      {feedback && (
        <p
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-md border px-3 py-2 text-sm ${feedback.kind === 'ok'
            ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            : 'border-red-400/50 bg-red-500/10 text-red-700 dark:text-red-300'
            }`}
        >
          {feedback.text}
        </p>
      )}

      {/* Upload bar */}
      {canWrite && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold">{t.mediaUploadHeading}</h2>
          <form onSubmit={handleUpload} className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="space-y-1 md:col-span-3">
              <label htmlFor="media-file" className="block text-xs font-medium">
                {t.mediaFileLabel}
              </label>
              <FileDropZone
                hint={t.dropFilesHint}
                disabled={uploading}
                onFiles={(files) => void handleDroppedFiles(files)}
                className="p-2"
              >
                <input
                  id="media-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,application/pdf,.ppt,.pptx,.pps,.ppsx,.odp"
                  onChange={handleFileChange}
                  className="w-full text-xs"
                />
                {selectedFile && (
                  <p className="mt-1 truncate text-[11px] font-medium text-sky-700 dark:text-sky-300">
                    {selectedFile.name}
                  </p>
                )}
              </FileDropZone>
            </div>

            <div className="space-y-1 md:col-span-3">
              <label htmlFor="media-title" className="block text-xs font-medium">
                {t.mediaTitleLabel}
              </label>
              <input
                id="media-title"
                type="text"
                placeholder={t.mediaTitlePlaceholder}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
              />
            </div>

            <div className="space-y-1 md:col-span-2">
              <label htmlFor="media-fit" className="block text-xs font-medium">
                {t.mediaFitLabel}
              </label>
              <select
                id="media-fit"
                value={fitMode}
                onChange={(e) => setFitMode(e.target.value as ImageFitMode)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
              >
                {IMAGE_FIT_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {t.mediaFitModes[mode]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 md:col-span-2">
              <label htmlFor="media-tags" className="block text-xs font-medium">
                {t.mediaTagsLabel}
              </label>
              <input
                id="media-tags"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
              />
            </div>

            <div className="flex items-end md:col-span-2">
              <button
                type="submit"
                disabled={uploading || !selectedFile}
                className="w-full whitespace-nowrap rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                {uploading ? t.mediaUploadingButton : t.mediaUploadButton}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Gallery header & search */}
      <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">
            {t.mediaHeading}{' '}
            <span className="font-normal text-slate-500 tabular-nums dark:text-slate-400">
              ({assets.length})
            </span>
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {canWriteSchedule && schedules.length > 0 && (
              <select
                aria-label={t.bibleAddToScheduleLabel}
                value={targetScheduleId}
                onChange={(e) => setTargetScheduleId(e.target.value)}
                className="rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
              >
                {schedules.map((sch) => (
                  <option key={sch.id} value={sch.id}>
                    {sch.title}
                  </option>
                ))}
              </select>
            )}
            <input
              type="search"
              aria-label={t.mediaSearchPlaceholder}
              placeholder={t.mediaSearchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-56 rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
            />
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.loading}</p>
        ) : assets.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {t.mediaEmptyTitle}
            </p>
            <p className="mt-1">{t.mediaEmptyDescription}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {assets.map((asset) => {
              const isVideo = asset.mimeType.startsWith('video/');
              const isPresentation = isPresentationMimeType(asset.mimeType);
              const isActiveLogo = !isVideo && !isPresentation && activeLogoImageUrl === asset.url;
              return (
                <article
                  key={asset.id}
                  className={`flex flex-col overflow-hidden rounded-md border ${
                    isActiveLogo
                      ? 'border-sky-500 ring-1 ring-sky-500/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-black">
                    {isActiveLogo && (
                      <span className="absolute top-2 left-2 z-10 rounded bg-sky-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                        ★ {t.mediaActiveLogoBadge}
                      </span>
                    )}
                    {isVideo ? (
                      <video
                        src={asset.url}
                        muted
                        loop
                        autoPlay
                        playsInline
                        className={`h-full w-full ${FIT_CLASSES[asset.fitMode]}`}
                      />
                    ) : isPresentation ? (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-slate-900 p-4 text-center text-white">
                        <span className="rounded bg-amber-500/20 px-2.5 py-1 text-xs font-bold tracking-wider text-amber-300 uppercase">
                          {t.mediaPdfBadge}
                        </span>
                        <p className="mt-2 line-clamp-2 text-xs font-medium text-slate-200">
                          {asset.title}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          {Math.max(1, asset.width || 1)} {t.mediaPagesCountLabel}
                        </p>
                      </div>
                    ) : (
                      <img
                        src={asset.url}
                        alt={asset.title}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full ${FIT_CLASSES[asset.fitMode]}`}
                      />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between space-y-3 p-3">
                    <div>
                      <h3 className="truncate text-sm font-semibold">{asset.title}</h3>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {asset.mimeType.replace(/^(image|video|application)\//, '').toUpperCase()} ·{' '}
                        {formatBytes(asset.sizeBytes)}
                        {isPresentation
                          ? ` · ${Math.max(1, asset.width || 1)} ${t.mediaPagesCountLabel}`
                          : asset.width > 0 && asset.height > 0
                            ? ` · ${asset.width}×${asset.height}`
                            : ''}
                      </p>
                      {asset.tags.length > 0 && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {asset.tags.join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                      {canWrite && !isPresentation && (
                        <select
                          aria-label={`${t.mediaFitLabel} ${asset.title}`}
                          value={asset.fitMode}
                          onChange={(e) =>
                            void handleFitModeUpdate(asset, e.target.value as ImageFitMode)
                          }
                          className="w-full rounded border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                        >
                          {IMAGE_FIT_MODES.map((mode) => (
                            <option key={mode} value={mode}>
                              {t.mediaFitModes[mode]}
                            </option>
                          ))}
                        </select>
                      )}
                      {canControlLive && socket && (
                        <button
                          type="button"
                          onClick={() => handleSendLive(asset)}
                          className="rounded bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-500"
                        >
                          {t.mediaSendLiveButton}
                        </button>
                      )}
                      {canWriteSchedule && schedules.length > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleAddToSchedule(asset)}
                          className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          {t.mediaAddToScheduleButton}
                        </button>
                      )}
                      {canControlLive && !isVideo && !isPresentation && (
                        <button
                          type="button"
                          onClick={() => void handleSetAsLogo(asset)}
                          className={`rounded border px-2.5 py-1 font-medium ${
                            activeLogoImageUrl === asset.url
                              ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-300'
                              : 'border-sky-500/60 bg-sky-500/10 text-sky-800 hover:bg-sky-500/20 dark:text-sky-300'
                          }`}
                        >
                          {activeLogoImageUrl === asset.url
                            ? t.mediaClearLogoButton
                            : t.mediaSetAsLogoButton}
                        </button>
                      )}
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(asset)}
                          className="ml-auto rounded border border-red-400/50 px-2 py-1 text-red-700 hover:bg-red-500/10 dark:text-red-300"
                        >
                          {t.mediaDeleteButton}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
