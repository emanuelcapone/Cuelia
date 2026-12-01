import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  DEFAULT_SLIDE_LAYOUT,
  SONG_SECTION_TYPES,
  isVideoMimeType,
  translateWorshipText,
  type MediaAsset,
  type PresentationTheme,
  type SlideFontSize,
  type SlideLayoutConfig,
  type SlideTextAlign,
  type Song,
  type SongImportFormat,
  type SongSection,
  type SongSectionType,
} from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import { ApiError } from '../lib/auth-api';
import { listMediaAssets, uploadMediaAsset } from '../lib/media-api';
import { listThemes } from '../lib/themes-api';
import {
  createSong,
  duplicateSong,
  importSongs,
  importSongsBatch,
  listSongs,
  setSongArchived,
  updateSong,
} from '../lib/songs-api';
import { buildUpdatedFavoriteTags, isSongFavorite } from '../lib/favorites';
import { FileDropZone } from './FileDropZone';

interface SongLibraryPanelProps {
  t: Messages;
  workspaceId: string;
  workspaceName: string;
  canWrite: boolean;
}

interface SongDraft {
  id: string | null;
  version: number | null;
  archived: boolean;
  title: string;
  author: string;
  language: string;
  musicalKey: string;
  ccliNumber: string;
  copyright: string;
  tagsText: string;
  notes: string;
  sections: SongSection[];
  defaultOrder: string[];
  themeId: string | null;
  backgroundVideoId: string | null;
  backgroundVideoUrl: string | null;
  layout: SlideLayoutConfig;
}

function makeSectionId(): string {
  return `sec_${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyDraft(t: Messages): SongDraft {
  const firstId = makeSectionId();
  return {
    id: null,
    version: null,
    archived: false,
    title: '',
    author: '',
    language: 'it',
    musicalKey: '',
    ccliNumber: '',
    copyright: '',
    tagsText: '',
    notes: '',
    sections: [
      {
        id: firstId,
        type: 'verse',
        label: `${t.sectionTypes.verse} 1`,
        lyrics: '',
      },
    ],
    defaultOrder: [firstId],
    themeId: null,
    backgroundVideoId: null,
    backgroundVideoUrl: null,
    layout: { ...DEFAULT_SLIDE_LAYOUT },
  };
}

function songToDraft(song: Song): SongDraft {
  return {
    id: song.id,
    version: song.version,
    archived: song.archived,
    title: song.title,
    author: song.author,
    language: song.language,
    musicalKey: song.musicalKey,
    ccliNumber: song.ccliNumber,
    copyright: song.copyright,
    tagsText: song.tags.join(', '),
    notes: song.notes,
    sections: song.sections.map((s) => ({ ...s })),
    defaultOrder: [...song.defaultOrder],
    themeId: song.themeId ?? null,
    backgroundVideoId: song.backgroundVideoId ?? null,
    backgroundVideoUrl: song.backgroundVideoUrl ?? null,
    layout: song.layout ? { ...DEFAULT_SLIDE_LAYOUT, ...song.layout } : { ...DEFAULT_SLIDE_LAYOUT },
  };
}

export function SongLibraryPanel({
  t,
  workspaceId,
  workspaceName,
  canWrite,
}: SongLibraryPanelProps) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [themes, setThemes] = useState<PresentationTheme[]>([]);
  const [videoAssets, setVideoAssets] = useState<MediaAsset[]>([]);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);

  const [mode, setMode] = useState<'editor' | 'import'>('editor');
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SongDraft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Import state
  const [importFormat, setImportFormat] = useState<SongImportFormat>('auto');
  const [importContent, setImportContent] = useState('');
  const [importBatchFiles, setImportBatchFiles] = useState<
    Array<{ filename: string; content: string }>
  >([]);
  const [importing, setImporting] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const [result, themeList, mediaList] = await Promise.all([
        listSongs({
          workspaceId,
          query,
          tag: selectedTag,
          includeArchived,
        }),
        listThemes(workspaceId).catch(() => [] as PresentationTheme[]),
        listMediaAssets(workspaceId).catch(() => [] as MediaAsset[]),
      ]);
      setSongs(result.songs);
      setAvailableTags(result.tags);
      setThemes(themeList);
      setVideoAssets(mediaList.filter((m) => isVideoMimeType(m.mimeType)));
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    } finally {
      setLoading(false);
    }
  }, [workspaceId, query, selectedTag, includeArchived, t.genericError]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLibrary();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loadLibrary]);

  // Reset editor selection when switching workspace
  useEffect(() => {
    setSelectedSongId(null);
    setDraft(null);
    setDirty(false);
    setFeedback(null);
    setMode('editor');
  }, [workspaceId]);

  const sectionsById = useMemo(() => {
    const map = new Map<string, SongSection>();
    if (draft) {
      for (const sec of draft.sections) map.set(sec.id, sec);
    }
    return map;
  }, [draft]);

  function openSong(song: Song) {
    setMode('editor');
    setSelectedSongId(song.id);
    setDraft(songToDraft(song));
    setDirty(false);
    setFeedback(null);
  }

  function startNewSong() {
    setMode('editor');
    setSelectedSongId(null);
    setDraft(createEmptyDraft(t));
    setDirty(true);
    setFeedback(null);
  }

  function updateDraft(updater: (prev: SongDraft) => SongDraft) {
    setDraft((prev) => (prev ? updater(prev) : prev));
    setDirty(true);
  }

  function handleAddSection(type: SongSectionType) {
    updateDraft((prev) => {
      const sameTypeCount = prev.sections.filter((s) => s.type === type).length;
      const label =
        type === 'verse'
          ? `${t.sectionTypes.verse} ${sameTypeCount + 1}`
          : sameTypeCount > 0
            ? `${t.sectionTypes[type]} ${sameTypeCount + 1}`
            : t.sectionTypes[type];
      const newSec: SongSection = {
        id: makeSectionId(),
        type,
        label,
        lyrics: '',
      };
      return {
        ...prev,
        sections: [...prev.sections, newSec],
        defaultOrder: [...prev.defaultOrder, newSec.id],
      };
    });
  }

  function handleSectionChange(index: number, patch: Partial<SongSection>) {
    updateDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((sec, idx) => (idx === index ? { ...sec, ...patch } : sec)),
    }));
  }

  function handleMoveSection(index: number, direction: -1 | 1) {
    updateDraft((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.sections.length) return prev;
      const next = [...prev.sections];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved!);
      return { ...prev, sections: next };
    });
  }

  function handleRemoveSection(sectionId: string) {
    updateDraft((prev) => {
      if (prev.sections.length <= 1) return prev;
      const nextSections = prev.sections.filter((s) => s.id !== sectionId);
      const nextOrder = prev.defaultOrder.filter((id) => id !== sectionId);
      return {
        ...prev,
        sections: nextSections,
        defaultOrder: nextOrder.length > 0 ? nextOrder : nextSections.map((s) => s.id),
      };
    });
  }

  function handleAppendToOrder(sectionId: string) {
    updateDraft((prev) => ({
      ...prev,
      defaultOrder: [...prev.defaultOrder, sectionId],
    }));
  }

  function handleMoveOrderItem(index: number, direction: -1 | 1) {
    updateDraft((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.defaultOrder.length) return prev;
      const next = [...prev.defaultOrder];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved!);
      return { ...prev, defaultOrder: next };
    });
  }

  function handleRemoveOrderItem(index: number) {
    updateDraft((prev) => {
      if (prev.defaultOrder.length <= 1) return prev;
      return {
        ...prev,
        defaultOrder: prev.defaultOrder.filter((_, idx) => idx !== index),
      };
    });
  }

  function handleResetOrder() {
    updateDraft((prev) => ({
      ...prev,
      defaultOrder: prev.sections.map((s) => s.id),
    }));
  }

  async function handleUploadSongBackgroundVideo(file?: File) {
    if (!file || !canWrite) return;
    setUploadingVideo(true);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('FILE_READ_ERROR'));
        reader.readAsDataURL(file);
      });
      const created = await uploadMediaAsset({
        workspaceId,
        title: file.name.replace(/\.[^.]+$/, '') || file.name,
        fileName: file.name,
        dataBase64,
        fitMode: 'cover',
        tags: [],
      });
      setVideoAssets((prev) => [created, ...prev]);
      updateDraft((p) => ({
        ...p,
        backgroundVideoId: created.id,
        backgroundVideoUrl: created.url,
      }));
    } catch {
      setFeedback({ kind: 'error', text: t.mediaUploadError });
    } finally {
      setUploadingVideo(false);
    }
  }

  async function handleSaveSong(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !canWrite) return;
    setFeedback(null);

    const trimmedTitle = draft.title.trim();
    const cleanedSections = draft.sections
      .map((s) => ({
        ...s,
        label: s.label.trim() || t.sectionTypes[s.type],
        lyrics: s.lyrics.trim(),
      }))
      .filter((s) => s.lyrics.length > 0);

    if (!trimmedTitle || cleanedSections.length === 0) {
      setFeedback({ kind: 'error', text: t.songValidationError });
      return;
    }

    const validIds = new Set(cleanedSections.map((s) => s.id));
    const cleanedOrder = draft.defaultOrder.filter((id) => validIds.has(id));
    const tags = draft.tagsText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const payload = {
      title: trimmedTitle,
      author: draft.author.trim(),
      language: draft.language.trim() || 'it',
      musicalKey: draft.musicalKey.trim(),
      ccliNumber: draft.ccliNumber.trim(),
      copyright: draft.copyright.trim(),
      notes: draft.notes.trim(),
      tags,
      sections: cleanedSections,
      defaultOrder: cleanedOrder.length > 0 ? cleanedOrder : cleanedSections.map((s) => s.id),
      themeId: draft.themeId,
      backgroundVideoId: draft.backgroundVideoId,
      backgroundVideoUrl: draft.backgroundVideoUrl,
      layout: draft.layout,
    };

    setSaving(true);
    try {
      const saved =
        draft.id === null
          ? await createSong(workspaceId, payload)
          : await updateSong(draft.id, payload, draft.version ?? undefined);

      setSelectedSongId(saved.id);
      setDraft(songToDraft(saved));
      setDirty(false);
      setFeedback({ kind: 'ok', text: t.songSavedFeedback });
      void loadLibrary();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
        setFeedback({ kind: 'error', text: t.songConflictError });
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
      const copy = await duplicateSong(draft.id);
      setSelectedSongId(copy.id);
      setDraft(songToDraft(copy));
      setDirty(false);
      setFeedback({ kind: 'ok', text: t.songDuplicatedFeedback });
      void loadLibrary();
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  async function handleToggleArchive() {
    if (!draft?.id || !canWrite) return;
    setFeedback(null);
    const nextArchived = !draft.archived;
    try {
      const updated = await setSongArchived(draft.id, nextArchived);
      setDraft(songToDraft(updated));
      setDirty(false);
      setFeedback({
        kind: 'ok',
        text: nextArchived ? t.songArchivedFeedback : t.songRestoredFeedback,
      });
      void loadLibrary();
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  function handleExportJson() {
    if (!draft) return;
    const exportPayload = {
      title: draft.title,
      author: draft.author,
      language: draft.language,
      musicalKey: draft.musicalKey,
      ccliNumber: draft.ccliNumber,
      copyright: draft.copyright,
      notes: draft.notes,
      tags: draft.tagsText
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      sections: draft.sections,
      defaultOrder: draft.defaultOrder,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    const slug = (draft.title || 'song')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    anchor.download = `${slug || 'song'}.cuelia.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function loadImportFiles(files: File[]) {
    if (files.length === 0) return;
    const loaded = await Promise.all(
      files.map(async (file) => ({
        filename: file.name,
        content: await file.text(),
      })),
    );
    setImportBatchFiles(loaded);
    if (loaded.length === 1) {
      setImportContent(loaded[0]!.content);
    } else {
      setImportContent('');
    }
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    await loadImportFiles(Array.from(fileList));
  }

  async function handleImportSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite) return;
    setFeedback(null);
    setImporting(true);
    try {
      const result =
        importBatchFiles.length > 0
          ? await importSongsBatch({
              workspaceId,
              format: importFormat,
              files: importBatchFiles,
            })
          : await importSongs({
              workspaceId,
              format: importFormat,
              content: importContent,
            });
      setImportContent('');
      setImportBatchFiles([]);
      setMode('editor');
      if (result.songs[0]) {
        setSelectedSongId(result.songs[0].id);
        setDraft(songToDraft(result.songs[0]));
        setDirty(false);
      }
      setFeedback({
        kind: 'ok',
        text: `${t.songImportSuccess}: ${result.importedCount} ${t.songsCountLabel}.`,
      });
      void loadLibrary();
    } catch {
      setFeedback({ kind: 'error', text: t.songImportError });
    } finally {
      setImporting(false);
    }
  }

  async function handleToggleFavorite(song: Song) {
    try {
      const updated = await updateSong(
        song.id,
        {
          title: song.title,
          author: song.author,
          language: song.language,
          musicalKey: song.musicalKey,
          copyright: song.copyright,
          ccliNumber: song.ccliNumber,
          notes: song.notes,
          tags: buildUpdatedFavoriteTags(song),
          sections: song.sections,
          defaultOrder: song.defaultOrder,
        },
        song.version,
      );
      setSongs((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      if (selectedSongId === updated.id && !dirty) {
        setDraft(songToDraft(updated));
      }
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  const displayedSongs = useMemo(() => {
    const base = onlyFavorites ? songs.filter((s) => isSongFavorite(s)) : songs;
    return [...base].sort((a, b) => Number(isSongFavorite(b)) - Number(isSongFavorite(a)));
  }, [songs, onlyFavorites]);

  const hasActiveFilters = Boolean(query.trim() || selectedTag || includeArchived);

  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr]">
      {/* Left column: Search, Filters & Song List */}
      <div className="flex flex-col rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">{t.songsHeading}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <span>{workspaceName}</span>
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">
                  {songs.length} {t.songsCountLabel}
                </span>
              </p>
            </div>

            {canWrite && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMode('import');
                    setFeedback(null);
                  }}
                  className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {t.songsImportButton}
                </button>
                <button
                  type="button"
                  onClick={startNewSong}
                  className="whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  {t.songsNewButton}
                </button>
              </div>
            )}
          </div>

          <input
            type="search"
            aria-label={t.songsSearchPlaceholder}
            placeholder={t.songsSearchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <select
              aria-label={t.songsAllTags}
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
              className="rounded-md border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
            >
              <option value="">{t.songsAllTags}</option>
              {availableTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
              <span>{t.songsShowArchived}</span>
            </label>

            <button
              type="button"
              aria-pressed={onlyFavorites}
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`rounded border px-2 py-1 text-xs font-medium ${
                onlyFavorites
                  ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {t.favoriteOnlyFilter}
            </button>
          </div>
        </div>

        <div className="max-h-[620px] flex-1 overflow-y-auto">
          {loading ? (
            <div className="space-y-3 p-4">
              <div className="h-10 rounded bg-slate-200/70 dark:bg-slate-800/70" />
              <div className="h-10 rounded bg-slate-200/70 dark:bg-slate-800/70" />
              <div className="h-10 rounded bg-slate-200/70 dark:bg-slate-800/70" />
            </div>
          ) : songs.length === 0 ? (
            <div className="space-y-3 p-6 text-center">
              <p className="text-sm font-medium">
                {hasActiveFilters ? t.songsNoMatches : t.songsEmptyTitle}
              </p>
              {!hasActiveFilters && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.songsEmptyDescription}
                </p>
              )}
              {canWrite && !hasActiveFilters && (
                <button
                  type="button"
                  onClick={startNewSong}
                  className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  {t.songsNewButton}
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {displayedSongs.map((item) => {
                const isSelected = mode === 'editor' && selectedSongId === item.id;
                const fav = isSongFavorite(item);
                return (
                  <li key={item.id} className="flex items-center">
                    {canWrite && (
                      <button
                        type="button"
                        title={t.favoriteToggleLabel}
                        aria-label={`${t.favoriteToggleLabel}: ${item.title}`}
                        aria-pressed={fav}
                        onClick={() => void handleToggleFavorite(item)}
                        className={`shrink-0 px-2 py-2 text-sm ${
                          fav
                            ? 'text-amber-500'
                            : 'text-slate-300 hover:text-amber-500 dark:text-slate-600'
                        }`}
                      >
                        {fav ? '★' : '☆'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openSong(item)}
                      className={`w-full px-4 py-3 text-left transition-colors ${
                        isSelected
                          ? 'bg-sky-500/10 text-slate-950 dark:bg-sky-500/15 dark:text-white'
                          : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium">{item.title}</span>
                        <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {item.sections.length} {t.songsSectionsCount}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {[
                          item.author || null,
                          item.language.toUpperCase(),
                          item.musicalKey || null,
                          item.tags.length > 0 ? item.tags.join(', ') : null,
                          item.archived ? t.songsArchivedLabel : null,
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
      </div>

      {/* Right column: Import Panel OR Song Editor */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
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

        {mode === 'import' && canWrite ? (
          <form onSubmit={handleImportSubmit} className="space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-semibold">{t.songImportHeading}</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {t.songImportDescription}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMode('editor')}
                className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
              >
                {t.cancel}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="song-import-format" className="block text-sm font-medium">
                  {t.songImportFormatLabel}
                </label>
                <select
                  id="song-import-format"
                  value={importFormat}
                  onChange={(e) => setImportFormat(e.target.value as SongImportFormat)}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
                >
                  {(Object.keys(t.songImportFormats) as SongImportFormat[]).map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {t.songImportFormats[fmt]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="song-import-file" className="block text-sm font-medium">
                  {t.songImportFileLabel}
                </label>
                <FileDropZone
                  hint={t.dropFilesHint}
                  disabled={importing}
                  onFiles={(files) => void loadImportFiles(files)}
                  className="p-2.5"
                >
                  <input
                    id="song-import-file"
                    type="file"
                    multiple
                    accept=".xml,.cho,.chordpro,.pro,.usr,.txt,.json"
                    onChange={(e) => void handleImportFile(e)}
                    className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-transparent file:px-3 file:py-1.5 file:text-xs file:font-medium dark:text-slate-300 dark:file:border-slate-700"
                  />
                </FileDropZone>
                {importBatchFiles.length > 0 && (
                  <p className="flex flex-wrap items-center gap-2 text-xs text-sky-700 dark:text-sky-300">
                    <span>
                      {importBatchFiles.length} {t.songImportBatchSelected}{' '}
                      {importBatchFiles
                        .slice(0, 5)
                        .map((f) => f.filename)
                        .join(', ')}
                      {importBatchFiles.length > 5 ? '…' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setImportBatchFiles([]);
                        setImportContent('');
                      }}
                      className="underline hover:no-underline"
                    >
                      {t.songImportBatchClear}
                    </button>
                  </p>
                )}
              </div>
            </div>

            {importBatchFiles.length <= 1 && (
              <div className="space-y-1">
                <label htmlFor="song-import-content" className="block text-sm font-medium">
                  {t.songImportContentLabel}
                </label>
                <textarea
                  id="song-import-content"
                  required={importBatchFiles.length === 0}
                  rows={10}
                  placeholder={t.songImportContentPlaceholder}
                  value={importContent}
                  onChange={(e) => setImportContent(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-transparent p-3 font-mono text-xs dark:border-slate-700"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={importing}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {t.songImportSubmit}
            </button>
          </form>
        ) : !draft ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">{t.songsSelectPrompt}</p>
            {canWrite && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={startNewSong}
                  className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  {t.songsNewButton}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('import')}
                  className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {t.songsImportButton}
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSaveSong} className="space-y-6">
            {/* Top action bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="truncate text-lg font-semibold">
                  {draft.title.trim() || t.songsNewButton}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {[
                    draft.version !== null ? `v${draft.version}` : null,
                    draft.archived ? t.songsArchivedLabel : null,
                    dirty ? t.songUnsavedNotice : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || (canWrite ? workspaceName : t.songReadOnlyNotice)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {t.songsExportJsonButton}
                </button>

                {canWrite && draft.id && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleDuplicate()}
                      className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {t.songDuplicateButton}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleArchive()}
                      className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {draft.archived ? t.songRestoreButton : t.songArchiveButton}
                    </button>
                  </>
                )}

                {canWrite && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="whitespace-nowrap rounded-md bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                  >
                    {saving ? t.songSavingButton : t.songSaveButton}
                  </button>
                )}
              </div>
            </div>

            {/* Song metadata fields */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="song-title" className="block text-sm font-medium">
                  {t.songTitleLabel}
                </label>
                <input
                  id="song-title"
                  type="text"
                  required
                  disabled={!canWrite}
                  maxLength={160}
                  value={draft.title}
                  onChange={(e) => updateDraft((p) => ({ ...p, title: e.target.value }))}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm disabled:opacity-70 dark:border-slate-700"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="song-language" className="block text-sm font-medium">
                  {t.songLanguageLabel}
                </label>
                <input
                  id="song-language"
                  type="text"
                  disabled={!canWrite}
                  maxLength={16}
                  placeholder="it, en, es…"
                  value={draft.language}
                  onChange={(e) => updateDraft((p) => ({ ...p, language: e.target.value }))}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm disabled:opacity-70 dark:border-slate-700"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="song-author" className="block text-sm font-medium">
                  {t.songAuthorLabel}
                </label>
                <input
                  id="song-author"
                  type="text"
                  disabled={!canWrite}
                  maxLength={160}
                  value={draft.author}
                  onChange={(e) => updateDraft((p) => ({ ...p, author: e.target.value }))}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm disabled:opacity-70 dark:border-slate-700"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="song-key" className="block text-sm font-medium">
                  {t.songKeyLabel}
                </label>
                <input
                  id="song-key"
                  type="text"
                  disabled={!canWrite}
                  maxLength={24}
                  placeholder="G, Am, D…"
                  value={draft.musicalKey}
                  onChange={(e) => updateDraft((p) => ({ ...p, musicalKey: e.target.value }))}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm disabled:opacity-70 dark:border-slate-700"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="song-ccli" className="block text-sm font-medium">
                  {t.songCcliLabel}
                </label>
                <input
                  id="song-ccli"
                  type="text"
                  disabled={!canWrite}
                  maxLength={40}
                  value={draft.ccliNumber}
                  onChange={(e) => updateDraft((p) => ({ ...p, ccliNumber: e.target.value }))}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm disabled:opacity-70 dark:border-slate-700"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="song-tags" className="block text-sm font-medium">
                  {t.songTagsLabel}
                </label>
                <input
                  id="song-tags"
                  type="text"
                  disabled={!canWrite}
                  placeholder={t.songTagsPlaceholder}
                  value={draft.tagsText}
                  onChange={(e) => updateDraft((p) => ({ ...p, tagsText: e.target.value }))}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm disabled:opacity-70 dark:border-slate-700"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="song-copyright" className="block text-sm font-medium">
                  {t.songCopyrightLabel}
                </label>
                <input
                  id="song-copyright"
                  type="text"
                  disabled={!canWrite}
                  maxLength={240}
                  value={draft.copyright}
                  onChange={(e) => updateDraft((p) => ({ ...p, copyright: e.target.value }))}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm disabled:opacity-70 dark:border-slate-700"
                />
              </div>
            </div>

            {/* Per-song theme, background video & layout style */}
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40">
              <div>
                <h4 className="text-sm font-semibold">{t.songStyleHeading}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.songStyleDescription}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <label htmlFor="song-theme" className="block text-xs font-medium">
                    {t.scheduleItemThemeLabel}
                  </label>
                  <select
                    id="song-theme"
                    disabled={!canWrite}
                    value={draft.themeId ?? ''}
                    onChange={(e) => updateDraft((p) => ({ ...p, themeId: e.target.value || null }))}
                    className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                  >
                    <option value="">{t.scheduleItemThemeDefault}</option>
                    {themes.map((th) => (
                      <option key={th.id} value={th.id}>
                        {th.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="song-bg-video" className="block text-xs font-medium">
                    {t.scheduleItemBgVideoLabel}
                  </label>
                  <select
                    id="song-bg-video"
                    disabled={!canWrite}
                    value={draft.backgroundVideoId ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value || null;
                      const asset = nextId ? videoAssets.find((v) => v.id === nextId) : undefined;
                      updateDraft((p) => ({
                        ...p,
                        backgroundVideoId: nextId,
                        backgroundVideoUrl: asset?.url ?? null,
                      }));
                    }}
                    className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                  >
                    <option value="">{t.scheduleItemBgVideoNone}</option>
                    {videoAssets.map((vid) => (
                      <option key={vid.id} value={vid.id}>
                        🎬 {vid.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="song-layout-font" className="block text-xs font-medium">
                    {t.slideFontSizeLabel}
                  </label>
                  <select
                    id="song-layout-font"
                    disabled={!canWrite}
                    value={draft.layout.fontSize}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        layout: { ...p.layout, fontSize: e.target.value as SlideFontSize },
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                  >
                    {(['sm', 'md', 'lg', 'xl'] as SlideFontSize[]).map((sz) => (
                      <option key={sz} value={sz}>
                        {t.slideFontOptions[sz]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="song-layout-align" className="block text-xs font-medium">
                    {t.slideAlignLabel}
                  </label>
                  <select
                    id="song-layout-align"
                    disabled={!canWrite}
                    value={draft.layout.textAlign}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        layout: { ...p.layout, textAlign: e.target.value as SlideTextAlign },
                      }))
                    }
                    className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                  >
                    {(['left', 'center', 'right'] as SlideTextAlign[]).map((al) => (
                      <option key={al} value={al}>
                        {t.slideAlignOptions[al]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {canWrite && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <FileDropZone
                    hint={t.dropFilesHint}
                    disabled={uploadingVideo}
                    onFiles={(files) => void handleUploadSongBackgroundVideo(files[0])}
                    className="p-2"
                  >
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">
                      <span>
                        {uploadingVideo ? t.liveUploadingMedia : t.themeQuickUploadVideoLabel}
                      </span>
                      <input
                        type="file"
                        disabled={uploadingVideo}
                        accept="video/mp4,video/webm"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          void handleUploadSongBackgroundVideo(file);
                        }}
                        className="sr-only"
                      />
                    </label>
                  </FileDropZone>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="flex items-center gap-1.5">
                      <span>{t.slideMaxLinesLabel}</span>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={draft.layout.maxLinesPerSlide}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            layout: {
                              ...p.layout,
                              maxLinesPerSlide: Math.min(
                                12,
                                Math.max(1, Number(e.target.value) || 4),
                              ),
                            },
                          }))
                        }
                        className="w-14 rounded border border-slate-300 bg-transparent px-1.5 py-0.5 text-xs tabular-nums dark:border-slate-700"
                      />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={draft.layout.showSectionLabel}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            layout: { ...p.layout, showSectionLabel: e.target.checked },
                          }))
                        }
                      />
                      <span>{t.slideShowSectionLabel}</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={draft.layout.uppercase}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            layout: { ...p.layout, uppercase: e.target.checked },
                          }))
                        }
                      />
                      <span>{t.slideUppercaseLabel}</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Structured sections */}
            <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">{t.songSectionsHeading}</h4>
                {canWrite && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['verse', 'chorus', 'pre_chorus', 'bridge', 'outro'] as SongSectionType[]).map(
                      (type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => handleAddSection(type)}
                          className="whitespace-nowrap rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          + {t.sectionTypes[type]}
                        </button>
                      ),
                    )}
                  </div>
                )}
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {draft.sections.map((section, index) => (
                  <div key={section.id} className="space-y-2.5 py-4 first:pt-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <select
                          aria-label={`${t.songSectionTypeLabel} ${index + 1}`}
                          disabled={!canWrite}
                          value={section.type}
                          onChange={(e) =>
                            handleSectionChange(index, {
                              type: e.target.value as SongSectionType,
                            })
                          }
                          className="rounded-md border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
                        >
                          {SONG_SECTION_TYPES.map((st) => (
                            <option key={st} value={st}>
                              {t.sectionTypes[st]}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          aria-label={`${t.songSectionLabelInput} ${index + 1}`}
                          disabled={!canWrite}
                          maxLength={60}
                          value={section.label}
                          onChange={(e) => handleSectionChange(index, { label: e.target.value })}
                          className="w-40 rounded-md border border-slate-300 bg-transparent px-2.5 py-1 text-xs font-medium dark:border-slate-700"
                        />
                      </div>

                      {canWrite && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => handleAppendToOrder(section.id)}
                            className="whitespace-nowrap rounded border border-slate-300 px-2 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            {t.songAddToOrder}
                          </button>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => handleMoveSection(index, -1)}
                            className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40 dark:border-slate-700"
                          >
                            {t.songMoveUp}
                          </button>
                          <button
                            type="button"
                            disabled={index === draft.sections.length - 1}
                            onClick={() => handleMoveSection(index, 1)}
                            className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40 dark:border-slate-700"
                          >
                            {t.songMoveDown}
                          </button>
                          {draft.sections.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSection(section.id)}
                              className="rounded border border-red-400/60 px-2 py-1 text-red-700 hover:bg-red-500/10 dark:text-red-300"
                            >
                              {t.songRemoveSection}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <textarea
                      aria-label={`${t.songSectionLyricsLabel} ${section.label}`}
                      disabled={!canWrite}
                      rows={4}
                      placeholder={t.songSectionLyricsPlaceholder}
                      value={section.lyrics}
                      onChange={(e) => handleSectionChange(index, { lyrics: e.target.value })}
                      className="w-full rounded-md border border-slate-300 bg-transparent p-3 text-sm leading-relaxed disabled:opacity-75 dark:border-slate-700"
                    />

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor={`song-sec-trans-${section.id}`}
                          className="text-xs font-medium text-slate-600 dark:text-slate-400"
                        >
                          {t.songSectionTranslationLabel}
                        </label>
                        {canWrite && section.lyrics.trim().length > 0 && (
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() =>
                                handleSectionChange(index, {
                                  translationLyrics: translateWorshipText(section.lyrics, 'en'),
                                })
                              }
                              className="rounded border border-sky-400/50 bg-sky-500/10 px-2 py-0.5 font-medium text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
                            >
                              {t.songSectionAutoTranslateEn}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSectionChange(index, {
                                  translationLyrics: translateWorshipText(section.lyrics, 'it'),
                                })
                              }
                              className="rounded border border-sky-400/50 bg-sky-500/10 px-2 py-0.5 font-medium text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
                            >
                              {t.songSectionAutoTranslateIt}
                            </button>
                          </div>
                        )}
                      </div>
                      <textarea
                        id={`song-sec-trans-${section.id}`}
                        aria-label={`${t.songSectionTranslationLabel} ${section.label}`}
                        disabled={!canWrite}
                        rows={2}
                        placeholder={t.songSectionTranslationPlaceholder}
                        value={section.translationLyrics ?? ''}
                        onChange={(e) =>
                          handleSectionChange(index, { translationLyrics: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300/80 bg-slate-50/40 p-2.5 text-xs italic leading-relaxed disabled:opacity-75 dark:border-slate-800 dark:bg-slate-950/40"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Default section playback order */}
            <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold">{t.songOrderHeading}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.songOrderDescription}
                  </p>
                </div>
                {canWrite && (
                  <button
                    type="button"
                    onClick={handleResetOrder}
                    className="whitespace-nowrap rounded-md border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {t.songOrderReset}
                  </button>
                )}
              </div>

              <ol className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {draft.defaultOrder.map((secId, idx) => {
                  const sec = sectionsById.get(secId);
                  if (!sec) return null;
                  return (
                    <li
                      key={`${secId}-${idx}`}
                      className="flex items-center justify-between gap-3 py-2 text-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {idx + 1}.
                        </span>
                        <span className="truncate font-medium">{sec.label}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {t.sectionTypes[sec.type]}
                        </span>
                      </div>
                      {canWrite && (
                        <div className="flex items-center gap-1.5 text-xs shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveOrderItem(idx, -1)}
                            className="rounded border border-slate-300 px-2 py-0.5 disabled:opacity-40 dark:border-slate-700"
                          >
                            {t.songMoveUp}
                          </button>
                          <button
                            type="button"
                            disabled={idx === draft.defaultOrder.length - 1}
                            onClick={() => handleMoveOrderItem(idx, 1)}
                            className="rounded border border-slate-300 px-2 py-0.5 disabled:opacity-40 dark:border-slate-700"
                          >
                            {t.songMoveDown}
                          </button>
                          {draft.defaultOrder.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveOrderItem(idx)}
                              className="rounded border border-slate-300 px-2 py-0.5 text-red-700 dark:border-slate-700 dark:text-red-300"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>

            {/* Control room notes */}
            <div className="space-y-1 border-t border-slate-200 pt-5 dark:border-slate-800">
              <label htmlFor="song-notes" className="block text-sm font-medium">
                {t.songNotesLabel}
              </label>
              <textarea
                id="song-notes"
                disabled={!canWrite}
                rows={2}
                maxLength={2000}
                value={draft.notes}
                onChange={(e) => updateDraft((p) => ({ ...p, notes: e.target.value }))}
                className="w-full rounded-md border border-slate-300 bg-transparent p-2.5 text-sm disabled:opacity-75 dark:border-slate-700"
              />
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
