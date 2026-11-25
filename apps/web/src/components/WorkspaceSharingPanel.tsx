import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  ShareGroupSummary,
  ThemeMode,
  WorkspaceSummary,
} from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import {
  ApiError,
  coSignShareWorkspaces,
  fetchWorkspaceSharing,
  leaveShareGroup,
  updateWorkspaceConfig,
} from '../lib/auth-api';

interface WorkspaceSharingPanelProps {
  t: Messages;
  activeWorkspace: WorkspaceSummary;
  onWorkspacesChanged: (workspaces: WorkspaceSummary[]) => void;
}

interface CoSignerInput {
  identifier: string;
  password: string;
}

export function WorkspaceSharingPanel({
  t,
  activeWorkspace,
  onWorkspacesChanged,
}: WorkspaceSharingPanelProps) {
  // Workspace configuration form state (syncs when activeWorkspace changes)
  const [wsName, setWsName] = useState(activeWorkspace.name);
  const [defaultTheme, setDefaultTheme] = useState<ThemeMode>(activeWorkspace.defaultTheme);
  const [allowRemoteControl, setAllowRemoteControl] = useState(activeWorkspace.allowRemoteControl);
  const [stageViewEnabled, setStageViewEnabled] = useState(activeWorkspace.stageViewEnabled);
  const [sessionNote, setSessionNote] = useState(activeWorkspace.sessionNote);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configFeedback, setConfigFeedback] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);

  // Dual/multi-admin sharing state
  const [groups, setGroups] = useState<ShareGroupSummary[]>([]);
  const [groupName, setGroupName] = useState('');
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [coSigners, setCoSigners] = useState<CoSignerInput[]>([{ identifier: '', password: '' }]);
  const [coSigning, setCoSigning] = useState(false);
  const [confirmLeaveId, setConfirmLeaveId] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setWsName(activeWorkspace.name);
    setDefaultTheme(activeWorkspace.defaultTheme);
    setAllowRemoteControl(activeWorkspace.allowRemoteControl);
    setStageViewEnabled(activeWorkspace.stageViewEnabled);
    setSessionNote(activeWorkspace.sessionNote);
    setConfigFeedback(null);
  }, [activeWorkspace]);

  const loadSharing = useCallback(async () => {
    try {
      const data = await fetchWorkspaceSharing();
      setGroups(data.groups);
      onWorkspacesChanged(data.workspaces);
    } catch {
      // Keep existing state if fetch fails transiently.
    }
  }, [onWorkspacesChanged]);

  useEffect(() => {
    void loadSharing();
  }, [loadSharing]);

  async function handleSaveConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConfigFeedback(null);
    setSavingConfig(true);
    try {
      await updateWorkspaceConfig(activeWorkspace.id, {
        name: wsName,
        defaultTheme,
        allowRemoteControl,
        stageViewEnabled,
        sessionNote,
      });
      await loadSharing();
      setConfigFeedback({ kind: 'ok', text: t.configSaved });
    } catch {
      setConfigFeedback({ kind: 'error', text: t.genericError });
    } finally {
      setSavingConfig(false);
    }
  }

  function updateCoSigner(index: number, field: keyof CoSignerInput, value: string) {
    setCoSigners((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    );
  }

  function addCoSignerRow() {
    setCoSigners((prev) => [...prev, { identifier: '', password: '' }]);
  }

  function removeCoSignerRow(index: number) {
    setCoSigners((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev));
  }

  async function handleCoSignSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setShareFeedback(null);
    setCoSigning(true);
    try {
      const result = await coSignShareWorkspaces({
        currentAdminPassword,
        coSigners,
        ...(groupName.trim() ? { groupName: groupName.trim() } : {}),
      });
      setGroups(result.groups);
      onWorkspacesChanged(result.workspaces);
      setCurrentAdminPassword('');
      setCoSigners([{ identifier: '', password: '' }]);
      setGroupName('');
      setShareFeedback({ kind: 'ok', text: t.coSignSuccess });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'INVALID_CREDENTIALS') {
          setShareFeedback({ kind: 'error', text: t.invalidCredentials });
        } else if (error.code === 'INVALID_COSIGNER_CREDENTIALS') {
          setShareFeedback({ kind: 'error', text: t.invalidCoSignerCredentialsError });
        } else if (error.code === 'INVALID_COSIGNER') {
          setShareFeedback({ kind: 'error', text: t.invalidCoSignerError });
        } else {
          setShareFeedback({ kind: 'error', text: t.genericError });
        }
      } else {
        setShareFeedback({ kind: 'error', text: t.genericError });
      }
    } finally {
      setCoSigning(false);
    }
  }

  async function handleLeaveGroup(groupId: string) {
    setShareFeedback(null);
    try {
      await leaveShareGroup(groupId);
      setConfirmLeaveId(null);
      await loadSharing();
      setShareFeedback({ kind: 'ok', text: t.shareGroupLeft });
    } catch {
      setShareFeedback({ kind: 'error', text: t.genericError });
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-300 bg-white/80 p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900/80">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold">{t.workspaceConfigHeading}</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {t.workspaceConfigDescription}
            </p>
          </div>
          <span className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-600">
            {activeWorkspace.isOwn
              ? activeWorkspace.sharedViaGroupIds.length > 0
                ? t.sharedWorkspaceBadge
                : t.privateIsolationBadge
              : t.sharedWorkspaceBadge}
          </span>
        </div>

        <form onSubmit={handleSaveConfig} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="ws-config-name" className="block text-sm font-medium">
                {t.workspaceNameLabel}
              </label>
              <input
                id="ws-config-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="ws-config-theme" className="block text-sm font-medium">
                {t.defaultThemeLabel}
              </label>
              <select
                id="ws-config-theme"
                value={defaultTheme}
                onChange={(e) => setDefaultTheme(e.target.value as ThemeMode)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
              >
                <option value="dark">{t.dark}</option>
                <option value="light">{t.light}</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="ws-config-note" className="block text-sm font-medium">
              {t.sessionNoteLabel}
            </label>
            <input
              id="ws-config-note"
              type="text"
              maxLength={500}
              placeholder={t.sessionNotePlaceholder}
              value={sessionNote}
              onChange={(e) => setSessionNote(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
            />
          </div>

          <div className="flex flex-wrap gap-6 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={allowRemoteControl}
                onChange={(e) => setAllowRemoteControl(e.target.checked)}
              />
              <span>{t.allowRemoteControlLabel}</span>
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={stageViewEnabled}
                onChange={(e) => setStageViewEnabled(e.target.checked)}
              />
              <span>{t.stageViewEnabledLabel}</span>
            </label>
          </div>

          {configFeedback && (
            <p
              role={configFeedback.kind === 'error' ? 'alert' : 'status'}
              className={
                configFeedback.kind === 'error'
                  ? 'rounded-md border border-red-400/50 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300'
                  : 'rounded-md border border-emerald-400/50 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300'
              }
            >
              {configFeedback.text}
            </p>
          )}

          <button
            type="submit"
            disabled={savingConfig}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
          >
            {t.saveConfigSubmit}
          </button>
        </form>
      </section>

      <section className="space-y-5 rounded-lg border border-slate-300 bg-white/80 p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900/80">
        <div>
          <h2 className="text-xl font-semibold">{t.sharingHeading}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.sharingDescription}</p>
        </div>

        {shareFeedback && (
          <p
            role={shareFeedback.kind === 'error' ? 'alert' : 'status'}
            className={
              shareFeedback.kind === 'error'
                ? 'rounded-md border border-red-400/50 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300'
                : 'rounded-md border border-emerald-400/50 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300'
            }
          >
            {shareFeedback.text}
          </p>
        )}

        {groups.length === 0 ? (
          <p className="rounded-md border border-slate-200 px-3 py-2.5 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
            {t.sharingNone}
          </p>
        ) : (
          <ul className="space-y-3">
            {groups.map((group) => (
              <li
                key={group.id}
                className="rounded-md border border-slate-200 p-4 dark:border-slate-700"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{group.name}</h3>
                  {confirmLeaveId === group.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleLeaveGroup(group.id)}
                        className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-500"
                      >
                        {t.confirmLeaveShareGroup}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLeaveId(null)}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-600"
                      >
                        {t.cancel}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmLeaveId(group.id)}
                      className="rounded-md border border-red-400/60 px-2.5 py-1 text-xs text-red-700 hover:bg-red-500/10 dark:text-red-300"
                    >
                      {t.leaveShareGroup}
                    </button>
                  )}
                </div>

                <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {group.members.map((member) => (
                    <li key={member.workspaceId}>
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {member.workspaceName}
                      </span>{' '}
                      — {t.verifiedByLabel}: {member.verifiedByName}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}

        <form
          onSubmit={handleCoSignSubmit}
          className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-700"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="share-group-name" className="block text-sm font-medium">
                {t.sharingGroupNameLabel}
              </label>
              <input
                id="share-group-name"
                type="text"
                maxLength={80}
                placeholder={t.sharingGroupNamePlaceholder}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="share-own-password" className="block text-sm font-medium">
                {t.yourAdminPasswordLabel}
              </label>
              <input
                id="share-own-password"
                type="password"
                required
                autoComplete="current-password"
                value={currentAdminPassword}
                onChange={(e) => setCurrentAdminPassword(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
              />
            </div>
          </div>

          <div className="space-y-3">
            {coSigners.map((signer, index) => (
              <div
                key={index}
                className="rounded-md border border-slate-200 p-3 dark:border-slate-700"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t.coSignerHeading} #{index + 1}
                  </span>
                  {coSigners.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCoSignerRow(index)}
                      className="text-xs text-red-600 hover:underline dark:text-red-400"
                    >
                      {t.removeCoSignerButton}
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor={`cosigner-email-${index}`}
                      className="block text-xs font-medium"
                    >
                      {t.coSignerEmailLabel}
                    </label>
                    <input
                      id={`cosigner-email-${index}`}
                      type="text"
                      required
                      placeholder={t.identifierPlaceholder}
                      value={signer.identifier}
                      onChange={(e) => updateCoSigner(index, 'identifier', e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`cosigner-password-${index}`}
                      className="block text-xs font-medium"
                    >
                      {t.coSignerPasswordLabel}
                    </label>
                    <input
                      id={`cosigner-password-${index}`}
                      type="password"
                      required
                      value={signer.password}
                      onChange={(e) => updateCoSigner(index, 'password', e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-600"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={addCoSignerRow}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              {t.addCoSignerButton}
            </button>

            <button
              type="submit"
              disabled={coSigning}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {t.coSignSubmit}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
