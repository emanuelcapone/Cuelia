import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { Messages } from '../i18n';
import { exportWorkspaceBackup, restoreWorkspaceBackup } from '../lib/backup-api';
import { FileDropZone } from './FileDropZone';

interface WorkspaceBackupPanelProps {
  t: Messages;
  workspaceId: string;
  workspaceName: string;
  onRestored?: () => void;
}

export function WorkspaceBackupPanel({
  t,
  workspaceId,
  workspaceName,
  onRestored,
}: WorkspaceBackupPanelProps) {
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [selectedFileText, setSelectedFileText] = useState<string>('');
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  async function handleExport() {
    setExporting(true);
    setFeedback(null);
    setErrorText(null);
    try {
      const bundle = await exportWorkspaceBackup(workspaceId);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const safeName = workspaceName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'workspace';
      const dateStamp = new Date().toISOString().slice(0, 10);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `cuelia-backup-${safeName}-${dateStamp}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      setFeedback(
        `${t.backupExportedFeedback} (${bundle.songs.length} ${t.songsCountLabel}, ${bundle.schedules.length} ${t.schedulesCountLabel}, ${bundle.themes.length} ${t.navThemes.toLowerCase()})`,
      );
    } catch {
      setErrorText(t.genericError);
    } finally {
      setExporting(false);
    }
  }

  async function loadSelectedFile(file?: File) {
    setFeedback(null);
    setErrorText(null);
    if (!file) {
      setSelectedFileText('');
      setSelectedFileName('');
      return;
    }
    try {
      const text = await file.text();
      setSelectedFileText(text);
      setSelectedFileName(file.name);
    } catch {
      setSelectedFileText('');
      setSelectedFileName('');
      setErrorText(t.backupInvalidError);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    await loadSelectedFile(event.target.files?.[0]);
  }

  async function handleRestore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFileText) return;
    setRestoring(true);
    setFeedback(null);
    setErrorText(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(selectedFileText);
    } catch {
      setErrorText(t.backupInvalidError);
      setRestoring(false);
      return;
    }

    try {
      const result = await restoreWorkspaceBackup(workspaceId, parsed);
      setFeedback(
        `${t.backupRestoredFeedback}: ${result.restoredSongs} ${t.songsCountLabel}, ${result.restoredSchedules} ${t.schedulesCountLabel}, ${result.restoredThemes} ${t.navThemes.toLowerCase()}.`,
      );
      setSelectedFileText('');
      setSelectedFileName('');
      onRestored?.();
    } catch {
      setErrorText(t.backupInvalidError);
    } finally {
      setRestoring(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-1">
          <h2 className="text-lg font-semibold">{t.backupHeading}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t.backupDescription}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.backupSecurityNote}</p>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExport()}
          className="whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
        >
          {exporting ? t.backupExportingButton : t.backupExportButton}
        </button>
      </div>

      {feedback && (
        <p className="rounded-md border border-emerald-400/50 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
          {feedback}
        </p>
      )}

      {errorText && (
        <p
          role="alert"
          className="rounded-md border border-red-400/50 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300"
        >
          {errorText}
        </p>
      )}

      <form
        onSubmit={(e) => void handleRestore(e)}
        className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800"
      >
        <div className="min-w-[220px] flex-1 space-y-1">
          <label htmlFor="workspace-backup-file" className="block text-xs font-medium">
            {t.backupImportLabel}
          </label>
          <FileDropZone
            hint={t.dropFilesHint}
            disabled={restoring}
            onFiles={(files) => void loadSelectedFile(files[0])}
            className="p-2"
          >
            <input
              id="workspace-backup-file"
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileChange(e)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-transparent file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-slate-100 dark:text-slate-300 dark:file:border-slate-700 dark:hover:file:bg-slate-800"
            />
          </FileDropZone>
          {selectedFileName && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{selectedFileName}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={!selectedFileText || restoring}
          className="whitespace-nowrap rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {restoring ? t.backupRestoringButton : t.backupRestoreButton}
        </button>
      </form>
    </section>
  );
}
