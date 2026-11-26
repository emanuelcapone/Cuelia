import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  DEFAULT_SLIDE_LAYOUT,
  IMAGE_FIT_MODES,
  generateScheduleItemSlides,
  isPdfMimeType,
  isVideoMimeType,
  mediaAssetToScheduleItem,
  translateWorshipText,
  type ImageFitMode,
  type MediaAsset,
  type PresentationTheme,
  type Schedule,
  type ScheduleInput,
  type ScheduleItem,
  type SlideFontSize,
  type SlideLayoutConfig,
  type SlideTextAlign,
  type Song,
} from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import { ApiError } from '../lib/auth-api';
import { listMediaAssets } from '../lib/media-api';
import {
  createSchedule,
  duplicateSchedule,
  listSchedules,
  setScheduleArchived,
  updateSchedule,
} from '../lib/schedules-api';
import { listSongs } from '../lib/songs-api';
import { listThemes } from '../lib/themes-api';
import { SlidePreviewStage } from './SlidePreviewStage';

interface SchedulesPanelProps {
  t: Messages;
  workspaceId: string;
  workspaceName: string;
  canWrite: boolean;
}

interface ScheduleDraft {
  id: string | null;
  version: number | null;
  archived: boolean;
  title: string;
  serviceDate: string;
  notes: string;
  items: ScheduleItem[];
}

function makeItemId(): string {
  return `item_${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyScheduleDraft(): ScheduleDraft {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: null,
    version: null,
    archived: false,
    title: '',
    serviceDate: today,
    notes: '',
    items: [],
  };
}

function scheduleToDraft(schedule: Schedule): ScheduleDraft {
  return {
    id: schedule.id,
    version: schedule.version,
    archived: schedule.archived,
    title: schedule.title,
    serviceDate: schedule.serviceDate,
    notes: schedule.notes,
    items: schedule.items.map((item) => ({
      ...item,
      layout: { ...DEFAULT_SLIDE_LAYOUT, ...item.layout },
      songSnapshot: item.songSnapshot
        ? {
            ...item.songSnapshot,
            sections: item.songSnapshot.sections.map((s) => ({ ...s })),
            order: [...item.songSnapshot.order],
          }
        : null,
    })),
  };
}

function createSongScheduleItem(song: Song): ScheduleItem {
  const sections = song.sections.map((section) => ({ ...section }));
  const order =
    song.defaultOrder.length > 0 ? [...song.defaultOrder] : sections.map((s) => s.id);
  return {
    id: makeItemId(),
    kind: 'song',
    title: song.title,
    subtitle: [song.author, song.musicalKey].filter(Boolean).join(' · '),
    notes: song.notes,
    songId: song.id,
    songSnapshot: {
      author: song.author,
      language: song.language,
      musicalKey: song.musicalKey,
      sections,
      order,
    },
    customBody: '',
    layout: { ...DEFAULT_SLIDE_LAYOUT },
  };
}

function createCustomScheduleItem(kind: 'custom_text' | 'bible', t: Messages): ScheduleItem {
  const isBible = kind === 'bible';
  return {
    id: makeItemId(),
    kind,
    title: isBible ? t.scheduleItemKinds.bible : t.scheduleItemKinds.custom_text,
    subtitle: '',
    notes: '',
    songId: null,
    songSnapshot: null,
    customBody: '',
    layout: { ...DEFAULT_SLIDE_LAYOUT, showSectionLabel: isBible },
  };
}

function appendSlideBreak(text: string): string {
  const trimmedEnd = text.replace(/\s+$/, '');
  if (!trimmedEnd) return '---\n';
  return `${trimmedEnd}\n---\n`;
}

export function SchedulesPanel({ t, workspaceId, workspaceName, canWrite }: SchedulesPanelProps) {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [themes, setThemes] = useState<PresentationTheme[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);

  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ScheduleDraft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const [songPickerOpen, setSongPickerOpen] = useState(false);
  const [songPickerQuery, setSongPickerQuery] = useState('');
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    try {
      const [scheduleRes, songRes, themeRes, mediaRes] = await Promise.all([
        listSchedules({ workspaceId, query: searchQuery, includeArchived }),
        listSongs({ workspaceId, includeArchived: false }),
        listThemes(workspaceId),
        listMediaAssets(workspaceId),
      ]);
      setSchedules(scheduleRes.schedules);
      setSongs(songRes.songs);
      setThemes(themeRes);
      setMediaAssets(mediaRes);
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    } finally {
      setLoading(false);
    }
  }, [workspaceId, searchQuery, includeArchived, t.genericError]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  // Reset editor state when switching workspace
  useEffect(() => {
    setSelectedScheduleId(null);
    setDraft(null);
    setDirty(false);
    setSelectedItemId(null);
    setActiveSlideIndex(0);
    setSongPickerOpen(false);
    setMediaPickerOpen(false);
    setFeedback(null);
  }, [workspaceId]);

  const selectedItem = useMemo(() => {
    if (!draft || !selectedItemId) return null;
    return draft.items.find((item) => item.id === selectedItemId) ?? null;
  }, [draft, selectedItemId]);

  const selectedItemSlides = useMemo(() => {
    if (!selectedItem) return [];
    return generateScheduleItemSlides(selectedItem);
  }, [selectedItem]);

  const filteredSongs = useMemo(() => {
    const q = songPickerQuery.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter(
      (song) =>
        song.title.toLowerCase().includes(q) ||
        song.author.toLowerCase().includes(q) ||
        song.tags.some((tag) => tag.toLowerCase().includes(q)),
    );
  }, [songs, songPickerQuery]);

  const videoAssets = useMemo(
    () => mediaAssets.filter((a) => isVideoMimeType(a.mimeType)),
    [mediaAssets],
  );

  function selectSchedule(schedule: Schedule) {
    setSelectedScheduleId(schedule.id);
    const nextDraft = scheduleToDraft(schedule);
    setDraft(nextDraft);
    setDirty(false);
    setSelectedItemId(nextDraft.items[0]?.id ?? null);
    setActiveSlideIndex(0);
    setSongPickerOpen(false);
    setFeedback(null);
  }

  function startNewSchedule() {
    setSelectedScheduleId(null);
    const nextDraft = createEmptyScheduleDraft();
    setDraft(nextDraft);
    setDirty(true);
    setSelectedItemId(null);
    setActiveSlideIndex(0);
    setSongPickerOpen(false);
    setFeedback(null);
  }

  function updateDraft(updater: (current: ScheduleDraft) => ScheduleDraft) {
    setDraft((current) => (current ? updater(current) : current));
    setDirty(true);
  }

  function updateSelectedItem(updater: (item: ScheduleItem) => ScheduleItem) {
    if (!selectedItemId) return;
    updateDraft((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === selectedItemId ? updater(item) : item)),
    }));
  }

  function updateSelectedLayout(patch: Partial<SlideLayoutConfig>) {
    updateSelectedItem((item) => ({
      ...item,
      layout: { ...item.layout, ...patch },
    }));
  }

  function handleAddSong(song: Song) {
    const item = createSongScheduleItem(song);
    updateDraft((current) => ({
      ...current,
      items: [...current.items, item],
    }));
    setSelectedItemId(item.id);
    setActiveSlideIndex(0);
    setSongPickerOpen(false);
    setSongPickerQuery('');
  }

  function handleAddCustomItem(kind: 'custom_text' | 'bible') {
    const item = createCustomScheduleItem(kind, t);
    updateDraft((current) => ({
      ...current,
      items: [...current.items, item],
    }));
    setSelectedItemId(item.id);
    setActiveSlideIndex(0);
  }

  function handleAddImage(asset: MediaAsset) {
    const item = mediaAssetToScheduleItem(asset);
    updateDraft((current) => ({
      ...current,
      items: [...current.items, item],
    }));
    setSelectedItemId(item.id);
    setActiveSlideIndex(0);
    setMediaPickerOpen(false);
  }

  function moveItem(fromIndex: number, toIndex: number) {
    updateDraft((current) => {
      if (toIndex < 0 || toIndex >= current.items.length || fromIndex === toIndex) {
        return current;
      }
      const next = [...current.items];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return current;
      next.splice(toIndex, 0, moved);
      return { ...current, items: next };
    });
  }

  function removeItem(itemId: string) {
    updateDraft((current) => {
      const next = current.items.filter((item) => item.id !== itemId);
      if (selectedItemId === itemId) {
        setSelectedItemId(next[0]?.id ?? null);
        setActiveSlideIndex(0);
      }
      return { ...current, items: next };
    });
  }

  function handleResetSongSnapshotFromLibrary() {
    if (!selectedItem || !selectedItem.songId) return;
    const librarySong = songs.find((s) => s.id === selectedItem.songId);
    if (!librarySong) return;
    const refreshed = createSongScheduleItem(librarySong);
    updateSelectedItem((item) => ({
      ...item,
      title: refreshed.title,
      subtitle: refreshed.subtitle,
      songSnapshot: refreshed.songSnapshot,
    }));
    setActiveSlideIndex(0);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !canWrite) return;

    if (!draft.title.trim()) {
      setFeedback({ kind: 'error', text: t.scheduleValidationError });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const payload: ScheduleInput = {
        title: draft.title.trim(),
        serviceDate: draft.serviceDate,
        notes: draft.notes,
        items: draft.items,
      };
      const saved = draft.id
        ? await updateSchedule(draft.id, payload, draft.version ?? undefined)
        : await createSchedule(workspaceId, payload);

      setSelectedScheduleId(saved.id);
      setDraft(scheduleToDraft(saved));
      setDirty(false);
      setFeedback({ kind: 'ok', text: t.scheduleSavedFeedback });
      await loadWorkspaceData();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
        setFeedback({ kind: 'error', text: t.scheduleConflictError });
      } else if (error instanceof ApiError && error.code === 'INVALID_SCHEDULE') {
        setFeedback({ kind: 'error', text: t.scheduleValidationError });
      } else {
        setFeedback({ kind: 'error', text: t.genericError });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate() {
    if (!draft?.id || !canWrite) return;
    setFeedback(null);
    try {
      const copy = await duplicateSchedule(draft.id);
      setSelectedScheduleId(copy.id);
      const nextDraft = scheduleToDraft(copy);
      setDraft(nextDraft);
      setSelectedItemId(nextDraft.items[0]?.id ?? null);
      setDirty(false);
      setFeedback({ kind: 'ok', text: t.scheduleDuplicatedFeedback });
      await loadWorkspaceData();
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  async function handleToggleArchive() {
    if (!draft?.id || !canWrite) return;
    setFeedback(null);
    try {
      const updated = await setScheduleArchived(draft.id, !draft.archived);
      setDraft(scheduleToDraft(updated));
      setDirty(false);
      setFeedback({
        kind: 'ok',
        text: updated.archived ? t.scheduleArchivedFeedback : t.scheduleRestoredFeedback,
      });
      await loadWorkspaceData();
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  const matchingLibrarySong = selectedItem?.songId
    ? songs.find((s) => s.id === selectedItem.songId)
    : undefined;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_1fr]">
      {/* Left rail: Schedules list */}
      <aside className="flex flex-col rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{t.schedulesHeading}</h2>
            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {workspaceName} · {schedules.length} {t.schedulesCountLabel}
            </p>
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={startNewSchedule}
              className="shrink-0 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {t.schedulesNewButton}
            </button>
          )}
        </div>

        <div className="mt-3 space-y-2.5">
          <input
            type="search"
            aria-label={t.schedulesSearchPlaceholder}
            placeholder={t.schedulesSearchPlaceholder}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
          />

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            <span>{t.schedulesShowArchived}</span>
          </label>
        </div>

        <div className="mt-4 flex-1 border-t border-slate-200 pt-3 dark:border-slate-800">
          {loading ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.loading}
            </p>
          ) : schedules.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm font-medium">{t.schedulesEmptyTitle}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t.schedulesEmptyDescription}
              </p>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {schedules.map((schedule) => {
                const isSelected = selectedScheduleId === schedule.id;
                return (
                  <li key={schedule.id}>
                    <button
                      type="button"
                      onClick={() => selectSchedule(schedule)}
                      className={`w-full rounded-md border px-3 py-2.5 text-left transition-colors ${
                        isSelected
                          ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40'
                          : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium">{schedule.title}</span>
                        {schedule.archived && (
                          <span className="shrink-0 text-[11px] text-amber-700 dark:text-amber-300">
                            {t.songsArchivedLabel}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {[
                          schedule.serviceDate || null,
                          `${schedule.items.length} ${t.scheduleItemsCountLabel}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Right studio editor */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        {!canWrite && (
          <p className="mb-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            {t.scheduleReadOnlyNotice}
          </p>
        )}

        {feedback && (
          <p
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            className={
              feedback.kind === 'error'
                ? 'mb-4 rounded-md border border-red-400/50 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300'
                : 'mb-4 rounded-md border border-emerald-400/50 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300'
            }
          >
            {feedback.text}
          </p>
        )}

        {!draft ? (
          <div className="flex min-h-[20rem] flex-col items-center justify-center text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">{t.schedulesSelectPrompt}</p>
            {canWrite && (
              <button
                type="button"
                onClick={startNewSchedule}
                className="mt-3 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                {t.schedulesNewButton}
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            {/* Schedule metadata & actions */}
            <div className="space-y-4 border-b border-slate-200 pb-5 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h3 className="text-lg font-semibold">
                    {draft.title.trim() || t.schedulesNewButton}
                  </h3>
                  {dirty && canWrite && (
                    <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                      {t.songUnsavedNotice}
                    </span>
                  )}
                </div>

                {canWrite && (
                  <div className="flex flex-wrap items-center gap-2">
                    {draft.id && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDuplicate()}
                          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          {t.songDuplicateButton}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleArchive()}
                          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          {draft.archived ? t.songRestoreButton : t.songArchiveButton}
                        </button>
                      </>
                    )}
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                    >
                      {saving ? t.scheduleSavingButton : t.scheduleSaveButton}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
                <div className="space-y-1">
                  <label htmlFor="schedule-title" className="block text-xs font-medium">
                    {t.scheduleTitleLabel}
                  </label>
                  <input
                    id="schedule-title"
                    type="text"
                    required
                    disabled={!canWrite}
                    placeholder={t.scheduleTitlePlaceholder}
                    value={draft.title}
                    onChange={(e) => updateDraft((c) => ({ ...c, title: e.target.value }))}
                    className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="schedule-date" className="block text-xs font-medium">
                    {t.scheduleDateLabel}
                  </label>
                  <input
                    id="schedule-date"
                    type="date"
                    disabled={!canWrite}
                    value={draft.serviceDate}
                    onChange={(e) => updateDraft((c) => ({ ...c, serviceDate: e.target.value }))}
                    className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="schedule-notes" className="block text-xs font-medium">
                  {t.scheduleNotesLabel}
                </label>
                <input
                  id="schedule-notes"
                  type="text"
                  disabled={!canWrite}
                  value={draft.notes}
                  onChange={(e) => updateDraft((c) => ({ ...c, notes: e.target.value }))}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
                />
              </div>
            </div>

            {/* Schedule items sequence */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">
                  {t.scheduleItemsHeading}{' '}
                  <span className="font-normal text-slate-500 tabular-nums dark:text-slate-400">
                    ({draft.items.length})
                  </span>
                </h4>

                {canWrite && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSongPickerOpen((open) => !open);
                        setMediaPickerOpen(false);
                      }}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.scheduleAddSongButton}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddCustomItem('custom_text')}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.scheduleAddCustomButton}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddCustomItem('bible')}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.scheduleAddBibleButton}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMediaPickerOpen((open) => !open);
                        setSongPickerOpen(false);
                      }}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.scheduleAddImageButton}
                    </button>
                  </div>
                )}
              </div>

              {songPickerOpen && canWrite && (
                <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <input
                    type="search"
                    placeholder={t.scheduleSongPickerPlaceholder}
                    value={songPickerQuery}
                    onChange={(e) => setSongPickerQuery(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  {filteredSongs.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.scheduleNoSongsAvailable}
                    </p>
                  ) : (
                    <ul className="max-h-48 divide-y divide-slate-200 overflow-y-auto rounded border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                      {filteredSongs.map((song) => (
                        <li key={song.id}>
                          <button
                            type="button"
                            onClick={() => handleAddSong(song)}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <span className="truncate font-medium">{song.title}</span>
                            <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                              {[song.author, song.musicalKey].filter(Boolean).join(' · ')}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {mediaPickerOpen && canWrite && (
                <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  {mediaAssets.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.scheduleNoMediaAvailable}
                    </p>
                  ) : (
                    <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
                      {mediaAssets.map((asset) => {
                        const isVid = isVideoMimeType(asset.mimeType);
                        const isPdf = isPdfMimeType(asset.mimeType);
                        return (
                          <button
                            key={asset.id}
                            type="button"
                            onClick={() => handleAddImage(asset)}
                            className="overflow-hidden rounded-md border border-slate-200 bg-white text-left hover:border-sky-500 dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="aspect-video w-full bg-slate-950">
                              {isVid ? (
                                <video
                                  src={asset.url}
                                  muted
                                  playsInline
                                  className="h-full w-full object-contain"
                                />
                              ) : isPdf ? (
                                <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center text-white">
                                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 uppercase">
                                    {t.mediaPdfBadge}
                                  </span>
                                  <span className="mt-1 text-[10px] text-slate-400 tabular-nums">
                                    {Math.max(1, asset.width || 1)} {t.mediaPagesCountLabel}
                                  </span>
                                </div>
                              ) : (
                                <img
                                  src={asset.url}
                                  alt={asset.title}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-contain"
                                />
                              )}
                            </div>
                            <p className="truncate px-2 py-1.5 text-xs font-medium">
                              {asset.title}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {draft.items.length === 0 ? (
                <p className="rounded-md border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  {t.scheduleEmptyItems}
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {draft.items.map((item, idx) => {
                    const isSelected = item.id === selectedItemId;
                    const slideCount = generateScheduleItemSlides(item).length;
                    return (
                      <li
                        key={item.id}
                        draggable={canWrite}
                        onDragStart={() => setDraggedIndex(idx)}
                        onDragOver={(e) => {
                          if (canWrite) e.preventDefault();
                        }}
                        onDrop={() => {
                          if (canWrite && draggedIndex !== null) {
                            moveItem(draggedIndex, idx);
                          }
                          setDraggedIndex(null);
                        }}
                        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                          isSelected
                            ? 'bg-sky-50/70 dark:bg-sky-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItemId(item.id);
                            setActiveSlideIndex(0);
                          }}
                          className="flex min-w-0 flex-1 items-baseline gap-2.5 text-left"
                        >
                          <span className="w-5 shrink-0 text-xs font-medium text-slate-400 tabular-nums">
                            {idx + 1}.
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{item.title}</p>
                            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                              {t.scheduleItemKinds[item.kind]} · {slideCount} {t.slideCountLabel}
                              {item.subtitle ? ` · ${item.subtitle}` : ''}
                            </p>
                          </div>
                        </button>

                        {canWrite && (
                          <div className="flex items-center gap-1.5 text-xs">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveItem(idx, idx - 1)}
                              className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              {t.songMoveUp}
                            </button>
                            <button
                              type="button"
                              disabled={idx === draft.items.length - 1}
                              onClick={() => moveItem(idx, idx + 1)}
                              className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              {t.songMoveDown}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              className="rounded border border-red-400/60 px-2 py-0.5 text-red-700 hover:bg-red-500/10 dark:text-red-300"
                            >
                              {t.scheduleRemoveItem}
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Selected item slide editor & RF-02 preview */}
            {selectedItem && (
              <div className="space-y-5 border-t border-slate-200 pt-5 dark:border-slate-800">
                <SlidePreviewStage
                  t={t}
                  slides={selectedItemSlides}
                  layout={selectedItem.layout}
                  activeIndex={activeSlideIndex}
                  onSelectIndex={setActiveSlideIndex}
                  title={selectedItem.title}
                  subtitle={selectedItem.subtitle}
                  backgroundVideoUrl={selectedItem.backgroundVideoUrl}
                />

                {/* RF-02 Layout & pagination rules */}
                <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <h4 className="text-sm font-semibold">{t.slideLayoutHeading}</h4>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div className="space-y-1">
                      <label htmlFor="slide-max-lines" className="block text-xs font-medium">
                        {t.slideMaxLinesLabel}
                      </label>
                      <select
                        id="slide-max-lines"
                        disabled={!canWrite}
                        value={selectedItem.layout.maxLinesPerSlide}
                        onChange={(e) =>
                          updateSelectedLayout({ maxLinesPerSlide: Number(e.target.value) })
                        }
                        className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
                      >
                        {[2, 3, 4, 6, 8].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="slide-align" className="block text-xs font-medium">
                        {t.slideAlignLabel}
                      </label>
                      <select
                        id="slide-align"
                        disabled={!canWrite}
                        value={selectedItem.layout.textAlign}
                        onChange={(e) =>
                          updateSelectedLayout({ textAlign: e.target.value as SlideTextAlign })
                        }
                        className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
                      >
                        {(['left', 'center', 'right'] as const).map((align) => (
                          <option key={align} value={align}>
                            {t.slideAlignOptions[align]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="slide-font-size" className="block text-xs font-medium">
                        {t.slideFontSizeLabel}
                      </label>
                      <select
                        id="slide-font-size"
                        disabled={!canWrite}
                        value={selectedItem.layout.fontSize}
                        onChange={(e) =>
                          updateSelectedLayout({ fontSize: e.target.value as SlideFontSize })
                        }
                        className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
                      >
                        {(['sm', 'md', 'lg', 'xl'] as const).map((size) => (
                          <option key={size} value={size}>
                            {t.slideFontOptions[size]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="schedule-item-theme" className="block text-xs font-medium">
                        {t.scheduleItemThemeLabel}
                      </label>
                      <select
                        id="schedule-item-theme"
                        disabled={!canWrite}
                        value={selectedItem.themeId ?? ''}
                        onChange={(e) =>
                          updateSelectedItem((item) => ({
                            ...item,
                            themeId: e.target.value || null,
                          }))
                        }
                        className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
                      >
                        <option value="">{t.scheduleItemThemeDefault}</option>
                        {themes.map((th) => (
                          <option key={th.id} value={th.id}>
                            {th.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedItem.kind !== 'image' &&
                      selectedItem.kind !== 'video' &&
                      selectedItem.kind !== 'presentation' && (
                      <div className="space-y-1">
                        <label
                          htmlFor="schedule-item-bg-video"
                          className="block text-xs font-medium"
                        >
                          {t.scheduleItemBgVideoLabel}
                        </label>
                        <select
                          id="schedule-item-bg-video"
                          disabled={!canWrite}
                          value={selectedItem.backgroundVideoId ?? ''}
                          onChange={(e) => {
                            const nextId = e.target.value || null;
                            const asset = nextId
                              ? videoAssets.find((a) => a.id === nextId)
                              : undefined;
                            updateSelectedItem((item) => ({
                              ...item,
                              backgroundVideoId: nextId,
                              backgroundVideoUrl: asset?.url ?? null,
                            }));
                          }}
                          className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
                        >
                          <option value="">{t.scheduleItemBgVideoNone}</option>
                          {videoAssets.map((vid) => (
                            <option key={vid.id} value={vid.id}>
                              {vid.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-5 text-xs">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canWrite}
                        checked={selectedItem.layout.splitOnBlankLine}
                        onChange={(e) =>
                          updateSelectedLayout({ splitOnBlankLine: e.target.checked })
                        }
                      />
                      <span>{t.slideSplitBlankLineLabel}</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canWrite}
                        checked={selectedItem.layout.showSectionLabel}
                        onChange={(e) =>
                          updateSelectedLayout({ showSectionLabel: e.target.checked })
                        }
                      />
                      <span>{t.slideShowSectionLabel}</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canWrite}
                        checked={selectedItem.layout.uppercase}
                        onChange={(e) => updateSelectedLayout({ uppercase: e.target.checked })}
                      />
                      <span>{t.slideUppercaseLabel}</span>
                    </label>
                  </div>
                </div>

                {/* Item content editor: schedule-local song snapshot vs custom/bible */}
                {selectedItem.kind === 'song' && selectedItem.songSnapshot ? (
                  <div className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {t.scheduleLocalCopyHint}
                      </p>
                      {canWrite && matchingLibrarySong && (
                        <button
                          type="button"
                          onClick={handleResetSongSnapshotFromLibrary}
                          className="shrink-0 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          {t.scheduleSyncFromLibrary}
                        </button>
                      )}
                    </div>

                    {/* Local section playback order */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{t.songOrderHeading}</span>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSelectedItem((item) =>
                                item.songSnapshot
                                  ? {
                                      ...item,
                                      songSnapshot: {
                                        ...item.songSnapshot,
                                        order: item.songSnapshot.sections.map((s) => s.id),
                                      },
                                    }
                                  : item,
                              )
                            }
                            className="text-xs text-sky-700 hover:underline dark:text-sky-400"
                          >
                            {t.songOrderReset}
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedItem.songSnapshot.order.map((sectionId, orderIdx) => {
                          const sec = selectedItem.songSnapshot!.sections.find(
                            (s) => s.id === sectionId,
                          );
                          if (!sec) return null;
                          return (
                            <div
                              key={`${sectionId}-${orderIdx}`}
                              className="flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700"
                            >
                              <span>{sec.label}</span>
                              {canWrite && (
                                <>
                                  <button
                                    type="button"
                                    disabled={orderIdx === 0}
                                    aria-label={`${t.songMoveUp} ${sec.label}`}
                                    onClick={() =>
                                      updateSelectedItem((item) => {
                                        if (!item.songSnapshot) return item;
                                        const next = [...item.songSnapshot.order];
                                        const prev = next[orderIdx - 1];
                                        const curr = next[orderIdx];
                                        if (!prev || !curr) return item;
                                        next[orderIdx - 1] = curr;
                                        next[orderIdx] = prev;
                                        return {
                                          ...item,
                                          songSnapshot: { ...item.songSnapshot, order: next },
                                        };
                                      })
                                    }
                                    className="px-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 dark:hover:text-white"
                                  >
                                    ←
                                  </button>
                                  <button
                                    type="button"
                                    disabled={orderIdx === selectedItem.songSnapshot!.order.length - 1}
                                    aria-label={`${t.songMoveDown} ${sec.label}`}
                                    onClick={() =>
                                      updateSelectedItem((item) => {
                                        if (!item.songSnapshot) return item;
                                        const next = [...item.songSnapshot.order];
                                        const curr = next[orderIdx];
                                        const after = next[orderIdx + 1];
                                        if (!curr || !after) return item;
                                        next[orderIdx] = after;
                                        next[orderIdx + 1] = curr;
                                        return {
                                          ...item,
                                          songSnapshot: { ...item.songSnapshot, order: next },
                                        };
                                      })
                                    }
                                    className="px-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 dark:hover:text-white"
                                  >
                                    →
                                  </button>
                                  {selectedItem.songSnapshot!.order.length > 1 && (
                                    <button
                                      type="button"
                                      aria-label={`${t.songRemoveSection} ${sec.label}`}
                                      onClick={() =>
                                        updateSelectedItem((item) =>
                                          item.songSnapshot
                                            ? {
                                                ...item,
                                                songSnapshot: {
                                                  ...item.songSnapshot,
                                                  order: item.songSnapshot.order.filter(
                                                    (_, i) => i !== orderIdx,
                                                  ),
                                                },
                                              }
                                            : item,
                                        )
                                      }
                                      className="px-0.5 text-red-600 dark:text-red-400"
                                    >
                                      ×
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Local section lyrics editor with manual --- slide break helper */}
                    <div className="space-y-3">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t.slideBreakHint}
                      </p>
                      {selectedItem.songSnapshot.sections.map((section) => (
                        <div
                          key={section.id}
                          className="space-y-2 rounded-md border border-slate-200 p-3 dark:border-slate-800"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold">
                              {section.label} ({t.sectionTypes[section.type]})
                            </span>
                            {canWrite && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSelectedItem((item) =>
                                      item.songSnapshot
                                        ? {
                                            ...item,
                                            songSnapshot: {
                                              ...item.songSnapshot,
                                              order: [...item.songSnapshot.order, section.id],
                                            },
                                          }
                                        : item,
                                    )
                                  }
                                  className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                                >
                                  {t.songAddToOrder}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSelectedItem((item) =>
                                      item.songSnapshot
                                        ? {
                                            ...item,
                                            songSnapshot: {
                                              ...item.songSnapshot,
                                              sections: item.songSnapshot.sections.map((s) =>
                                                s.id === section.id
                                                  ? { ...s, lyrics: appendSlideBreak(s.lyrics) }
                                                  : s,
                                              ),
                                            },
                                          }
                                        : item,
                                    )
                                  }
                                  className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                                >
                                  {t.slideInsertBreakButton}
                                </button>
                              </div>
                            )}
                          </div>
                          <textarea
                            aria-label={`${section.label} ${t.songSectionLyricsLabel}`}
                            rows={4}
                            disabled={!canWrite}
                            value={section.lyrics}
                            onChange={(e) => {
                              const nextLyrics = e.target.value;
                              updateSelectedItem((item) =>
                                item.songSnapshot
                                  ? {
                                      ...item,
                                      songSnapshot: {
                                        ...item.songSnapshot,
                                        sections: item.songSnapshot.sections.map((s) =>
                                          s.id === section.id ? { ...s, lyrics: nextLyrics } : s,
                                        ),
                                      },
                                    }
                                  : item,
                              );
                            }}
                            className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-slate-700"
                          />
                          <div className="space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800/70">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {t.songSectionTranslationLabel}
                              </span>
                              {canWrite && (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={!section.lyrics.trim()}
                                    onClick={() =>
                                      updateSelectedItem((item) =>
                                        item.songSnapshot
                                          ? {
                                              ...item,
                                              songSnapshot: {
                                                ...item.songSnapshot,
                                                sections: item.songSnapshot.sections.map((s) =>
                                                  s.id === section.id
                                                    ? {
                                                        ...s,
                                                        translationLyrics: translateWorshipText(
                                                          s.lyrics,
                                                          'en',
                                                        ),
                                                      }
                                                    : s,
                                                ),
                                              },
                                            }
                                          : item,
                                      )
                                    }
                                    className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                                  >
                                    {t.songSectionAutoTranslateEn}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!section.lyrics.trim()}
                                    onClick={() =>
                                      updateSelectedItem((item) =>
                                        item.songSnapshot
                                          ? {
                                              ...item,
                                              songSnapshot: {
                                                ...item.songSnapshot,
                                                sections: item.songSnapshot.sections.map((s) =>
                                                  s.id === section.id
                                                    ? {
                                                        ...s,
                                                        translationLyrics: translateWorshipText(
                                                          s.lyrics,
                                                          'it',
                                                        ),
                                                      }
                                                    : s,
                                                ),
                                              },
                                            }
                                          : item,
                                      )
                                    }
                                    className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                                  >
                                    {t.songSectionAutoTranslateIt}
                                  </button>
                                </div>
                              )}
                            </div>
                            <textarea
                              aria-label={`${section.label} ${t.songSectionTranslationLabel}`}
                              rows={2}
                              disabled={!canWrite}
                              placeholder={t.songSectionTranslationPlaceholder}
                              value={section.translationLyrics ?? ''}
                              onChange={(e) => {
                                const nextTrans = e.target.value;
                                updateSelectedItem((item) =>
                                  item.songSnapshot
                                    ? {
                                        ...item,
                                        songSnapshot: {
                                          ...item.songSnapshot,
                                          sections: item.songSnapshot.sections.map((s) =>
                                            s.id === section.id
                                              ? { ...s, translationLyrics: nextTrans }
                                              : s,
                                          ),
                                        },
                                      }
                                    : item,
                                );
                              }}
                              className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 font-mono text-xs italic dark:border-slate-700"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : selectedItem.kind === 'image' || selectedItem.kind === 'video' ? (
                  <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label htmlFor="schedule-item-title" className="block text-xs font-medium">
                          {t.customSlideTitleLabel}
                        </label>
                        <input
                          id="schedule-item-title"
                          type="text"
                          disabled={!canWrite}
                          value={selectedItem.title}
                          onChange={(e) =>
                            updateSelectedItem((item) => ({ ...item, title: e.target.value }))
                          }
                          className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="schedule-item-image-fit"
                          className="block text-xs font-medium"
                        >
                          {t.mediaFitLabel}
                        </label>
                        <select
                          id="schedule-item-image-fit"
                          disabled={!canWrite}
                          value={selectedItem.imageFit ?? 'contain'}
                          onChange={(e) =>
                            updateSelectedItem((item) => ({
                              ...item,
                              imageFit: e.target.value as ImageFitMode,
                            }))
                          }
                          className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
                        >
                          {IMAGE_FIT_MODES.map((mode) => (
                            <option key={mode} value={mode}>
                              {t.mediaFitModes[mode]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ) : selectedItem.kind === 'presentation' ? (
                  <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label htmlFor="schedule-item-title" className="block text-xs font-medium">
                          {t.customSlideTitleLabel}
                        </label>
                        <input
                          id="schedule-item-title"
                          type="text"
                          disabled={!canWrite}
                          value={selectedItem.title}
                          onChange={(e) =>
                            updateSelectedItem((item) => ({ ...item, title: e.target.value }))
                          }
                          className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="schedule-item-page-count"
                          className="block text-xs font-medium"
                        >
                          {t.schedulePresentationPagesLabel}
                        </label>
                        <input
                          id="schedule-item-page-count"
                          type="number"
                          min={1}
                          max={200}
                          disabled={!canWrite}
                          value={selectedItem.pageCount ?? 1}
                          onChange={(e) => {
                            const nextCount = Math.min(
                              200,
                              Math.max(1, Number(e.target.value) || 1),
                            );
                            updateSelectedItem((item) => ({
                              ...item,
                              pageCount: nextCount,
                            }));
                            setActiveSlideIndex((prev) => Math.min(prev, nextCount - 1));
                          }}
                          className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm tabular-nums dark:border-slate-700"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label htmlFor="schedule-item-title" className="block text-xs font-medium">
                          {t.customSlideTitleLabel}
                        </label>
                        <input
                          id="schedule-item-title"
                          type="text"
                          disabled={!canWrite}
                          value={selectedItem.title}
                          onChange={(e) =>
                            updateSelectedItem((item) => ({ ...item, title: e.target.value }))
                          }
                          className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="schedule-item-subtitle"
                          className="block text-xs font-medium"
                        >
                          {t.customSlideSubtitleLabel}
                        </label>
                        <input
                          id="schedule-item-subtitle"
                          type="text"
                          disabled={!canWrite}
                          value={selectedItem.subtitle}
                          onChange={(e) =>
                            updateSelectedItem((item) => ({ ...item, subtitle: e.target.value }))
                          }
                          className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="schedule-item-body" className="block text-xs font-medium">
                          {t.customSlideBodyLabel}
                        </label>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSelectedItem((item) => ({
                                ...item,
                                customBody: appendSlideBreak(item.customBody),
                              }))
                            }
                            className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            {t.slideInsertBreakButton}
                          </button>
                        )}
                      </div>
                      <textarea
                        id="schedule-item-body"
                        rows={6}
                        disabled={!canWrite}
                        placeholder={t.customSlideBodyPlaceholder}
                        value={selectedItem.customBody}
                        onChange={(e) =>
                          updateSelectedItem((item) => ({ ...item, customBody: e.target.value }))
                        }
                        className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-slate-700"
                      />
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t.slideBreakHint}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="schedule-item-secondary-body"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        {t.customSlideSecondaryBodyLabel}
                      </label>
                      <textarea
                        id="schedule-item-secondary-body"
                        rows={4}
                        disabled={!canWrite}
                        placeholder={t.customSlideSecondaryBodyPlaceholder}
                        value={selectedItem.customSecondaryBody ?? ''}
                        onChange={(e) =>
                          updateSelectedItem((item) => ({
                            ...item,
                            customSecondaryBody: e.target.value,
                          }))
                        }
                        className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 font-mono text-xs italic dark:border-slate-700"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </form>
        )}
      </section>
    </div>
  );
}
