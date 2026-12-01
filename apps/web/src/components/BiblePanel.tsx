import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Socket } from 'socket.io-client';
import {
  biblePassageToScheduleItem,
  generateScheduleItemSlides,
  type BibleBookSummary,
  type BibleImportFormat,
  type BiblePassageResult,
  type BibleTranslationSummary,
  type BibleVerse,
  type LiveCommandAck,
  type LiveCommandPayload,
  type Schedule,
} from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import {
  deleteBibleTranslation,
  fetchBiblePassage,
  importBibleTranslation,
  listBibleBooks,
  listBibleTranslations,
  searchBibleVerses,
  updateBibleTranslation,
} from '../lib/bible-api';
import { listSchedules, updateSchedule } from '../lib/schedules-api';
import { getFavoriteBibleId, setFavoriteBibleId } from '../lib/favorites';
import { FileDropZone } from './FileDropZone';

interface BiblePanelProps {
  t: Messages;
  workspaceId: string;
  canWrite: boolean;
  canWriteSchedule: boolean;
  canControlLive: boolean;
  socket: Socket | null;
}

export function BiblePanel({
  t,
  workspaceId,
  canWrite,
  canWriteSchedule,
  canControlLive,
  socket,
}: BiblePanelProps) {
  const [translations, setTranslations] = useState<BibleTranslationSummary[]>([]);
  const [selectedTranslationId, setSelectedTranslationId] = useState('');
  const [favoriteBibleId, setFavoriteBibleIdState] = useState(() => getFavoriteBibleId(workspaceId));
  const [secondaryTranslationId, setSecondaryTranslationId] = useState('');
  const [books, setBooks] = useState<BibleBookSummary[]>([]);
  const [selectedBookId, setSelectedBookId] = useState('');
  const [selectedChapter, setSelectedChapter] = useState(1);
  const [fromVerse, setFromVerse] = useState(1);
  const [toVerse, setToVerse] = useState(6);
  const [versesPerSlide, setVersesPerSlide] = useState(2);
  const [showVerseNumbers, setShowVerseNumbers] = useState(true);

  const [refInput, setRefInput] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchResults, setSearchResults] = useState<BibleVerse[] | null>(null);
  const [passage, setPassage] = useState<BiblePassageResult | null>(null);
  const [secondaryPassage, setSecondaryPassage] = useState<BiblePassageResult | null>(null);
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);

  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [targetScheduleId, setTargetScheduleId] = useState('');

  const [showImport, setShowImport] = useState(false);
  const [importFormat, setImportFormat] = useState<BibleImportFormat>('auto');
  const [importCode, setImportCode] = useState('');
  const [importName, setImportName] = useState('');
  const [importLang, setImportLang] = useState('it');
  const [importContent, setImportContent] = useState('');
  const [importFileContent, setImportFileContent] = useState('');
  const [importFileMeta, setImportFileMeta] = useState<{ name: string; sizeBytes: number } | null>(
    null,
  );
  const [importBatchFiles, setImportBatchFiles] = useState<
    Array<{ filename: string; content: string; sizeBytes: number }>
  >([]);
  const [importing, setImporting] = useState(false);

  const [editingTranslation, setEditingTranslation] = useState(false);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editLang, setEditLang] = useState('it');
  const [savingRename, setSavingRename] = useState(false);

  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadTranslationsAndSchedules = useCallback(async () => {
    try {
      const [trList, schRes] = await Promise.all([
        listBibleTranslations(workspaceId),
        listSchedules({ workspaceId, includeArchived: false }),
      ]);
      setTranslations(trList);
      setSchedules(schRes.schedules);
      setTargetScheduleId((prev) =>
        prev && schRes.schedules.some((s) => s.id === prev) ? prev : (schRes.schedules[0]?.id ?? ''),
      );
      const storedFav = getFavoriteBibleId(workspaceId);
      setFavoriteBibleIdState(storedFav);
      setSelectedTranslationId((prev) => {
        if (prev && trList.some((tr) => tr.id === prev)) return prev;
        if (storedFav && trList.some((tr) => tr.id === storedFav)) return storedFav;
        return trList[0]?.id ?? '';
      });
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }, [workspaceId, t.genericError]);

  useEffect(() => {
    setPassage(null);
    setSecondaryPassage(null);
    setSearchResults(null);
    setFeedback(null);
    void loadTranslationsAndSchedules();
  }, [loadTranslationsAndSchedules]);

  // Load books whenever translation changes
  useEffect(() => {
    if (!selectedTranslationId) return;
    let active = true;

    async function loadBooks() {
      try {
        const list = await listBibleBooks(selectedTranslationId, workspaceId);
        if (!active) return;
        setBooks(list);
        const firstBook = list[0];
        if (firstBook) {
          setSelectedBookId(firstBook.id);
          const firstChap = firstBook.chapters[0] ?? 1;
          setSelectedChapter(firstChap);
          const loaded = await fetchBiblePassage({
            translationId: selectedTranslationId,
            workspaceId,
            book: firstBook.id,
            chapter: firstChap,
          });
          if (!active) return;
          setPassage(loaded);
          setFromVerse(loaded.startVerse);
          setToVerse(loaded.endVerse);
          setPreviewSlideIdx(0);
        }
      } catch {
        if (active) setBooks([]);
      }
    }

    void loadBooks();
    return () => {
      active = false;
    };
  }, [selectedTranslationId, workspaceId]);

  // Automatically load parallel passage when a secondary bilingual translation is selected
  useEffect(() => {
    if (
      !secondaryTranslationId ||
      secondaryTranslationId === selectedTranslationId ||
      !passage
    ) {
      setSecondaryPassage(null);
      return;
    }
    let active = true;
    const currentPassage = passage;
    async function loadSecondary() {
      try {
        const loaded = await fetchBiblePassage({
          translationId: secondaryTranslationId,
          workspaceId,
          book: currentPassage.bookId,
          chapter: currentPassage.chapter,
          from: currentPassage.startVerse,
          to: currentPassage.endVerse,
        });
        if (active) setSecondaryPassage(loaded);
      } catch {
        if (active) setSecondaryPassage(null);
      }
    }
    void loadSecondary();
    return () => {
      active = false;
    };
  }, [secondaryTranslationId, selectedTranslationId, passage, workspaceId]);

  const currentBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) ?? null,
    [books, selectedBookId],
  );

  const currentTranslation = useMemo(
    () => translations.find((tr) => tr.id === selectedTranslationId) ?? null,
    [translations, selectedTranslationId],
  );

  const previewItem = useMemo(() => {
    if (!passage) return null;
    return biblePassageToScheduleItem(passage, {
      versesPerSlide,
      showVerseNumbers,
      secondaryPassage,
    });
  }, [passage, versesPerSlide, showVerseNumbers, secondaryPassage]);

  const previewSlides = useMemo(
    () => (previewItem ? generateScheduleItemSlides(previewItem) : []),
    [previewItem],
  );

  async function handleOpenReference(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTranslationId || !refInput.trim()) return;
    setFeedback(null);
    try {
      const loaded = await fetchBiblePassage({
        translationId: selectedTranslationId,
        workspaceId,
        ref: refInput.trim(),
      });
      setPassage(loaded);
      setSelectedBookId(loaded.bookId);
      setSelectedChapter(loaded.chapter);
      setFromVerse(loaded.startVerse);
      setToVerse(loaded.endVerse);
      setPreviewSlideIdx(0);
    } catch {
      setFeedback({ kind: 'error', text: t.bibleNotFoundError });
    }
  }

  async function handleLoadRange(bookId: string, chapter: number, from?: number, to?: number) {
    if (!selectedTranslationId) return;
    setFeedback(null);
    try {
      const loaded = await fetchBiblePassage({
        translationId: selectedTranslationId,
        workspaceId,
        book: bookId,
        chapter,
        from,
        to,
      });
      setPassage(loaded);
      setFromVerse(loaded.startVerse);
      setToVerse(loaded.endVerse);
      setPreviewSlideIdx(0);
    } catch {
      setFeedback({ kind: 'error', text: t.bibleNotFoundError });
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTranslationId || searchInput.trim().length < 2) return;
    setFeedback(null);
    try {
      const hits = await searchBibleVerses(selectedTranslationId, workspaceId, searchInput.trim());
      setSearchResults(hits);
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  function handleSendLive() {
    if (!previewItem || !canControlLive || !socket) return;
    setFeedback(null);
    socket.emit(
      'live:command',
      {
        workspaceId,
        action: 'go_live',
        item: previewItem,
        slideIndex: previewSlideIdx,
      } satisfies LiveCommandPayload,
      (ack: LiveCommandAck) => {
        if (ack?.ok) {
          setFeedback({ kind: 'ok', text: t.bibleSentLiveFeedback });
        } else {
          setFeedback({ kind: 'error', text: t.genericError });
        }
      },
    );
  }

  async function handleAddToSchedule() {
    if (!previewItem || !targetScheduleId || !canWriteSchedule) return;
    const schedule = schedules.find((s) => s.id === targetScheduleId);
    if (!schedule) return;
    setFeedback(null);
    try {
      const itemWithUniqueId = {
        ...previewItem,
        id: `bible_${Math.random().toString(36).slice(2, 10)}`,
      };
      const updated = await updateSchedule(
        schedule.id,
        {
          title: schedule.title,
          serviceDate: schedule.serviceDate,
          notes: schedule.notes,
          items: [...schedule.items, itemWithUniqueId],
        },
        schedule.version,
      );
      setSchedules((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setFeedback({ kind: 'ok', text: t.bibleAddedToScheduleFeedback });
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  async function loadImportFiles(files: File[]) {
    if (files.length === 0) return;
    const loaded = await Promise.all(
      files.map(async (file) => ({
        filename: file.name,
        content: await file.text(),
        sizeBytes: file.size,
      })),
    );
    setImportBatchFiles(loaded);
    const first = loaded[0]!;
    setImportFileContent(first.content);
    setImportFileMeta({ name: first.filename, sizeBytes: first.sizeBytes });
    if (loaded.length === 1) {
      const baseName = first.filename.replace(/\.[^.]+$/, '');
      if (!importName) {
        setImportName(baseName);
      }
      if (!importCode) {
        setImportCode(
          baseName
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, '')
            .slice(0, 10),
        );
      }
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
    setImporting(true);
    setFeedback(null);
    try {
      let lastCreated: BibleTranslationSummary | null = null;
      if (importBatchFiles.length > 1) {
        for (const file of importBatchFiles) {
          const baseName = file.filename.replace(/\.[^.]+$/, '');
          const derivedCode = baseName
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, '')
            .slice(0, 10);
          lastCreated = await importBibleTranslation({
            workspaceId,
            format: importFormat,
            content: file.content,
            code: derivedCode || undefined,
            name: baseName || undefined,
            language: importLang.trim() || 'it',
          });
        }
      } else {
        const effectiveContent = importFileContent || importContent;
        if (!effectiveContent.trim()) {
          setImporting(false);
          return;
        }
        lastCreated = await importBibleTranslation({
          workspaceId,
          format: importFormat,
          content: effectiveContent,
          code: importCode.trim() || undefined,
          name: importName.trim() || undefined,
          language: importLang.trim() || 'it',
        });
      }
      const trList = await listBibleTranslations(workspaceId);
      setTranslations(trList);
      if (lastCreated) {
        setSelectedTranslationId(lastCreated.id);
      }
      setShowImport(false);
      setImportContent('');
      setImportFileContent('');
      setImportFileMeta(null);
      setImportBatchFiles([]);
      setImportCode('');
      setImportName('');
      setFeedback({ kind: 'ok', text: t.bibleImportSuccess });
    } catch {
      setFeedback({ kind: 'error', text: t.bibleImportError });
    } finally {
      setImporting(false);
    }
  }

  async function handleSaveRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentTranslation || !canWrite) return;
    setSavingRename(true);
    setFeedback(null);
    try {
      const updated = await updateBibleTranslation(currentTranslation.id, {
        name: editName.trim(),
        code: editCode.trim(),
        language: editLang.trim(),
      });
      setTranslations((prev) => prev.map((tr) => (tr.id === updated.id ? updated : tr)));
      setEditingTranslation(false);
      setFeedback({ kind: 'ok', text: t.bibleRenamedFeedback });
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    } finally {
      setSavingRename(false);
    }
  }

  async function handleDeleteCustomTranslation() {
    if (!currentTranslation || currentTranslation.isBuiltIn || !canWrite) return;
    setFeedback(null);
    try {
      await deleteBibleTranslation(currentTranslation.id);
      const trList = await listBibleTranslations(workspaceId);
      setTranslations(trList);
      setSelectedTranslationId(trList[0]?.id ?? '');
    } catch {
      setFeedback({ kind: 'error', text: t.genericError });
    }
  }

  const activeSlide = previewSlides[previewSlideIdx] ?? null;

  return (
    <div className="space-y-5">
      {feedback && (
        <p
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-md border px-3 py-2 text-sm ${
            feedback.kind === 'ok'
              ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-red-400/50 bg-red-500/10 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {/* Top translation & quick reference toolbar */}
      <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-semibold">{t.bibleHeading}</h2>
            <select
              aria-label={t.bibleTranslationLabel}
              value={selectedTranslationId}
              onChange={(e) => {
                setSelectedTranslationId(e.target.value);
                setEditingTranslation(false);
              }}
              className="rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
            >
              {translations.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {favoriteBibleId === tr.id ? '★ ' : ''}
                  {tr.code} — {tr.name} [{tr.language.toUpperCase()}]
                </option>
              ))}
            </select>
            {selectedTranslationId && (
              <button
                type="button"
                title={t.bibleFavoriteToggleLabel}
                aria-label={t.bibleFavoriteToggleLabel}
                aria-pressed={favoriteBibleId === selectedTranslationId}
                onClick={() => {
                  const next = favoriteBibleId === selectedTranslationId ? '' : selectedTranslationId;
                  setFavoriteBibleId(workspaceId, next || null);
                  setFavoriteBibleIdState(next);
                }}
                className={`rounded-md border px-2.5 py-1 text-sm ${
                  favoriteBibleId === selectedTranslationId
                    ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    : 'border-slate-300 text-slate-400 hover:text-amber-500 dark:border-slate-700'
                }`}
              >
                {favoriteBibleId === selectedTranslationId ? '★' : '☆'}
              </button>
            )}
            {translations.length > 1 && (
              <select
                aria-label={t.bibleSecondaryTranslationLabel}
                value={secondaryTranslationId}
                onChange={(e) => setSecondaryTranslationId(e.target.value)}
                className="rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
              >
                <option value="">{t.bibleSecondaryTranslationNone}</option>
                {translations
                  .filter((tr) => tr.id !== selectedTranslationId)
                  .map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      + {tr.code} — {tr.name} [{tr.language.toUpperCase()}]
                    </option>
                  ))}
              </select>
            )}
            {canWrite && currentTranslation && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditCode(currentTranslation.code);
                    setEditName(currentTranslation.name);
                    setEditLang(currentTranslation.language);
                    setEditingTranslation((v) => !v);
                  }}
                  className="rounded-md border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {t.bibleRenameButton}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteCustomTranslation()}
                  className="rounded-md border border-red-400/50 px-2.5 py-1 text-xs text-red-700 hover:bg-red-500/10 dark:text-red-300"
                >
                  {t.bibleDeleteTranslation}
                </button>
              </>
            )}
          </div>

          {canWrite && (
            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t.bibleImportToggle}
            </button>
          )}
        </div>

        {/* Optional Rename Form */}
        {editingTranslation && canWrite && currentTranslation && (
          <form
            onSubmit={(e) => void handleSaveRename(e)}
            className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800"
          >
            <div className="space-y-1">
              <label htmlFor="bible-rename-code" className="block text-xs font-medium">
                {t.bibleImportCodeLabel}
              </label>
              <input
                id="bible-rename-code"
                type="text"
                required
                value={editCode}
                onChange={(e) => setEditCode(e.target.value)}
                className="w-28 rounded-md border border-slate-300 bg-transparent px-2.5 py-1 text-xs dark:border-slate-700"
              />
            </div>
            <div className="min-w-[180px] flex-1 space-y-1">
              <label htmlFor="bible-rename-name" className="block text-xs font-medium">
                {t.bibleImportNameLabel}
              </label>
              <input
                id="bible-rename-name"
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1 text-xs dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="bible-rename-lang" className="block text-xs font-medium">
                {t.bibleImportLanguageLabel}
              </label>
              <input
                id="bible-rename-lang"
                type="text"
                required
                value={editLang}
                onChange={(e) => setEditLang(e.target.value)}
                className="w-20 rounded-md border border-slate-300 bg-transparent px-2.5 py-1 text-xs dark:border-slate-700"
              />
            </div>
            <button
              type="submit"
              disabled={savingRename}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950"
            >
              {t.bibleRenameSave}
            </button>
            <button
              type="button"
              onClick={() => setEditingTranslation(false)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t.bibleRenameCancel}
            </button>
          </form>
        )}

        {/* Optional Import Drawer */}
        {showImport && canWrite && (
          <form
            onSubmit={handleImportSubmit}
            className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800"
          >
            <h3 className="text-sm font-semibold">{t.bibleImportHeading}</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <label htmlFor="bible-import-format" className="block text-xs font-medium">
                  {t.bibleImportFormatLabel}
                </label>
                <select
                  id="bible-import-format"
                  value={importFormat}
                  onChange={(e) => setImportFormat(e.target.value as BibleImportFormat)}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                >
                  {(['auto', 'json', 'zefania_xml', 'osis_xml'] as const).map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {t.bibleImportFormats[fmt]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="bible-import-code" className="block text-xs font-medium">
                  {t.bibleImportCodeLabel}
                </label>
                <input
                  id="bible-import-code"
                  type="text"
                  value={importCode}
                  onChange={(e) => setImportCode(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="bible-import-name" className="block text-xs font-medium">
                  {t.bibleImportNameLabel}
                </label>
                <input
                  id="bible-import-name"
                  type="text"
                  value={importName}
                  onChange={(e) => setImportName(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="bible-import-lang" className="block text-xs font-medium">
                  {t.bibleImportLanguageLabel}
                </label>
                <input
                  id="bible-import-lang"
                  type="text"
                  value={importLang}
                  onChange={(e) => setImportLang(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="bible-import-file" className="block text-xs font-medium">
                {t.bibleImportFileLabel}
              </label>
              <FileDropZone
                hint={t.dropFilesHint}
                disabled={importing}
                onFiles={(files) => void loadImportFiles(files)}
                className="p-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="bible-import-file"
                    type="file"
                    multiple
                    accept=".json,.xml,.osis,.zefania"
                    onChange={(e) => void handleImportFile(e)}
                    className="text-xs"
                  />
                {importBatchFiles.length > 1 ? (
                  <span className="inline-flex items-center gap-2 rounded bg-sky-500/10 px-2 py-1 text-xs text-sky-800 dark:text-sky-300">
                    {importBatchFiles.length} {t.bibleImportMultipleLoaded}{' '}
                    {importBatchFiles.map((f) => f.filename).join(', ')}
                    <button
                      type="button"
                      onClick={() => {
                        setImportFileContent('');
                        setImportFileMeta(null);
                        setImportBatchFiles([]);
                      }}
                      className="underline hover:no-underline"
                    >
                      {t.bibleImportClearFile}
                    </button>
                  </span>
                ) : importFileMeta ? (
                  <span className="inline-flex items-center gap-2 rounded bg-sky-500/10 px-2 py-1 text-xs text-sky-800 dark:text-sky-300">
                    {t.bibleImportLoadedFile} {importFileMeta.name} (
                    {(importFileMeta.sizeBytes / (1024 * 1024)).toFixed(2)} MB)
                    <button
                      type="button"
                      onClick={() => {
                        setImportFileContent('');
                        setImportFileMeta(null);
                        setImportBatchFiles([]);
                      }}
                      className="underline hover:no-underline"
                    >
                      {t.bibleImportClearFile}
                    </button>
                  </span>
                ) : null}
                </div>
              </FileDropZone>
            </div>
            {!importFileMeta && (
              <div className="space-y-1">
                <label htmlFor="bible-import-content" className="block text-xs font-medium">
                  {t.bibleImportContentLabel}
                </label>
                <textarea
                  id="bible-import-content"
                  rows={4}
                  required
                  value={importContent}
                  onChange={(e) => setImportContent(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-transparent p-2 font-mono text-xs dark:border-slate-700"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={importing}
              className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950"
            >
              {t.bibleImportSubmit}
            </button>
          </form>
        )}

        {/* Direct reference jump & keyword search */}
        <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 md:grid-cols-2 dark:border-slate-800">
          <form onSubmit={handleOpenReference} className="flex gap-2">
            <input
              type="text"
              aria-label={t.bibleRefPlaceholder}
              placeholder={t.bibleRefPlaceholder}
              value={refInput}
              onChange={(e) => setRefInput(e.target.value)}
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
            />
            <button
              type="submit"
              className="whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950"
            >
              {t.bibleRefGoButton}
            </button>
          </form>

          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="search"
              aria-label={t.bibleSearchPlaceholder}
              placeholder={t.bibleSearchPlaceholder}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700"
            />
            <button
              type="submit"
              className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t.bibleSearchButton}
            </button>
          </form>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
        {/* Left: Book / Chapter / Verse range picker & search hits */}
        <aside className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1">
              <label htmlFor="bible-book" className="block text-xs font-medium">
                {t.bibleBookLabel}
              </label>
              <select
                id="bible-book"
                value={selectedBookId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedBookId(nextId);
                  const found = books.find((b) => b.id === nextId);
                  const chap = found?.chapters[0] ?? 1;
                  setSelectedChapter(chap);
                  void handleLoadRange(nextId, chap);
                }}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm dark:border-slate-700"
              >
                {books.map((book) => (
                  <option key={book.id} value={book.id}>
                    {book.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="bible-chapter" className="block text-xs font-medium">
                {t.bibleChapterLabel}
              </label>
              <select
                id="bible-chapter"
                value={selectedChapter}
                onChange={(e) => {
                  const chap = Number(e.target.value);
                  setSelectedChapter(chap);
                  if (selectedBookId) void handleLoadRange(selectedBookId, chap);
                }}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm tabular-nums dark:border-slate-700"
              >
                {(currentBook?.chapters ?? [1]).map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="bible-per-slide" className="block text-xs font-medium">
                {t.bibleVersesPerSlideLabel}
              </label>
              <select
                id="bible-per-slide"
                value={versesPerSlide}
                onChange={(e) => {
                  setVersesPerSlide(Number(e.target.value));
                  setPreviewSlideIdx(0);
                }}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm tabular-nums dark:border-slate-700"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="bible-from-verse" className="block text-xs font-medium">
                {t.bibleFromVerseLabel}
              </label>
              <input
                id="bible-from-verse"
                type="number"
                min={1}
                value={fromVerse}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value) || 1);
                  setFromVerse(val);
                  if (selectedBookId) void handleLoadRange(selectedBookId, selectedChapter, val, Math.max(val, toVerse));
                }}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm tabular-nums dark:border-slate-700"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="bible-to-verse" className="block text-xs font-medium">
                {t.bibleToVerseLabel}
              </label>
              <input
                id="bible-to-verse"
                type="number"
                min={1}
                value={toVerse}
                onChange={(e) => {
                  const val = Math.max(fromVerse, Number(e.target.value) || fromVerse);
                  setToVerse(val);
                  if (selectedBookId) void handleLoadRange(selectedBookId, selectedChapter, fromVerse, val);
                }}
                className="w-full rounded-md border border-slate-300 bg-transparent px-2.5 py-1.5 text-sm tabular-nums dark:border-slate-700"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={showVerseNumbers}
              onChange={(e) => setShowVerseNumbers(e.target.checked)}
            />
            {t.bibleShowVerseNumbersLabel}
          </label>

          {searchResults !== null && (
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              {searchResults.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.bibleSearchEmpty}</p>
              ) : (
                <ul className="max-h-64 space-y-1 overflow-y-auto">
                  {searchResults.map((hit) => (
                    <li key={`${hit.bookId}_${hit.chapter}_${hit.verse}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBookId(hit.bookId);
                          setSelectedChapter(hit.chapter);
                          void handleLoadRange(hit.bookId, hit.chapter, hit.verse, hit.verse);
                        }}
                        className="w-full rounded-md border border-slate-200 p-2 text-left text-xs hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                      >
                        <p className="font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                          {hit.bookName} {hit.chapter}:{hit.verse}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-slate-700 dark:text-slate-200">
                          {hit.text}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </aside>

        {/* Right: Preview & Direct Go Live / Add to Schedule */}
        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.biblePreviewHeading}
              </p>
              <h3 className="text-base font-semibold">
                {passage ? `${passage.reference} (${passage.translationCode})` : '—'}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canWriteSchedule && schedules.length > 0 && (
                <>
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
                  <button
                    type="button"
                    disabled={!previewItem}
                    onClick={() => void handleAddToSchedule()}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {t.bibleAddToScheduleButton}
                  </button>
                </>
              )}

              {canControlLive && (
                <button
                  type="button"
                  disabled={!previewItem || !socket}
                  onClick={handleSendLive}
                  className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  {t.bibleSendLiveButton}
                </button>
              )}
            </div>
          </div>

          {/* 16:9 slide preview */}
          <div className="flex aspect-video w-full flex-col justify-between overflow-hidden rounded-md border border-slate-800 bg-slate-950 p-6 text-white">
            <div className="flex items-center justify-between text-xs text-sky-400">
              <span>{passage?.reference ?? ''}</span>
              {previewSlides.length > 0 && (
                <span className="tabular-nums text-slate-400">
                  {previewSlideIdx + 1} / {previewSlides.length}
                </span>
              )}
            </div>
            <div className="flex flex-1 flex-col items-center justify-center space-y-2 text-center">
              {activeSlide ? (
                <>
                  <p className="whitespace-pre-line text-lg font-medium leading-relaxed sm:text-xl">
                    {activeSlide.text}
                  </p>
                  {activeSlide.secondaryText && (
                    <p className="whitespace-pre-line text-sm italic leading-relaxed text-sky-300/95">
                      {activeSlide.secondaryText}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-400">{t.slideNoSlides}</p>
              )}
            </div>
            <div className="text-right text-xs text-slate-400">
              {previewItem?.subtitle ?? (passage ? `${passage.reference} (${passage.translationCode})` : '')}
            </div>
          </div>

          {previewSlides.length > 1 && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                disabled={previewSlideIdx <= 0}
                onClick={() => setPreviewSlideIdx((i) => Math.max(0, i - 1))}
                className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t.slidePrev}
              </button>
              <span className="tabular-nums text-slate-500 dark:text-slate-400">
                {previewSlideIdx + 1} / {previewSlides.length}
              </span>
              <button
                type="button"
                disabled={previewSlideIdx >= previewSlides.length - 1}
                onClick={() => setPreviewSlideIdx((i) => Math.min(previewSlides.length - 1, i + 1))}
                className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t.slideNext}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
