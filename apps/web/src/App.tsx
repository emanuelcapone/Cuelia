import { useCallback, useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  formatUserIdentifier,
  hasPermission,
  type Locale,
  type SessionInfo,
  type WorkspaceSummary,
} from '../../../packages/contracts/src/index';
import { AuthEntryCard, BootstrapForm } from './components/AuthForms';
import { BiblePanel } from './components/BiblePanel';
import { LiveControlPanel } from './components/LiveControlPanel';
import { MediaPanel } from './components/MediaPanel';
import { RemoteControlPanel } from './components/RemoteControlPanel';
import { SchedulesPanel } from './components/SchedulesPanel';
import { SongLibraryPanel } from './components/SongLibraryPanel';
import { ThemesPanel } from './components/ThemesPanel';
import { UserManagementPanel } from './components/UserManagementPanel';
import { WorkspaceBackupPanel } from './components/WorkspaceBackupPanel';
import { WorkspaceSharingPanel } from './components/WorkspaceSharingPanel';
import { messages, resolveLocale } from './i18n';
import {
  fetchBootstrapStatus,
  fetchCurrentSession,
  getAuthToken,
  listWorkspaces,
  signOut,
  updateMyLocale,
} from './lib/auth-api';
import { DisplayPage } from './renderer/DisplayPage';

type WorkspaceSectionTab =
  | 'live'
  | 'remote'
  | 'songs'
  | 'schedules'
  | 'bible'
  | 'media'
  | 'themes'
  | 'admin';

export function App() {
  const [locale, setLocale] = useState<Locale>(() => resolveLocale(localStorage.getItem('locale')));
  const [dark, setDark] = useState(() => localStorage.getItem('theme') !== 'light');
  const [loading, setLoading] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<WorkspaceSectionTab>('songs');
  const [directorSocket, setDirectorSocket] = useState<Socket | null>(null);

  const t = messages[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    localStorage.setItem('locale', locale);
  }, [locale]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  const isDisplayRoute =
    location.pathname.startsWith('/display/') ||
    location.pathname === '/lyrics' ||
    location.pathname.startsWith('/lyrics/');
  const isRemoteRoute =
    location.pathname === '/remote' || location.pathname.startsWith('/remote/');
  const requestedWorkspaceFromQuery = new URLSearchParams(location.search).get('workspace');

  const refreshWorkspaces = useCallback(async (fallbackWorkspaceId?: string) => {
    try {
      const next = await listWorkspaces();
      setWorkspaces(next);
      setSelectedWorkspaceId((current) => {
        if (current && next.some((w) => w.id === current)) return current;
        if (fallbackWorkspaceId && next.some((w) => w.id === fallbackWorkspaceId)) {
          return fallbackWorkspaceId;
        }
        return next[0]?.id ?? '';
      });
    } catch {
      // Keep current workspace list if refresh fails transiently.
    }
  }, []);

  useEffect(() => {
    if (isDisplayRoute) return;
    let active = true;

    async function loadAuthState() {
      try {
        const [bootstrapStatus, currentSession] = await Promise.all([
          fetchBootstrapStatus(),
          fetchCurrentSession(),
        ]);
        if (!active) return;
        setNeedsBootstrap(bootstrapStatus.needsBootstrap);
        setSession(currentSession);
        if (currentSession) {
          setLocale(currentSession.user.locale);
          const preferredWorkspace =
            requestedWorkspaceFromQuery || currentSession.user.workspaceId;
          setSelectedWorkspaceId(preferredWorkspace);
          if (currentSession.user.role === 'remote') {
            setActiveTab('remote');
          }
          void refreshWorkspaces(preferredWorkspace);
        }
      } catch {
        if (!active) return;
        setSession(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAuthState();
    return () => {
      active = false;
    };
  }, [isDisplayRoute, refreshWorkspaces, requestedWorkspaceFromQuery]);

  useEffect(() => {
    if (isDisplayRoute || !session) {
      setDirectorSocket(null);
      return;
    }

    const token = getAuthToken();
    const socket = io({
      transports: ['websocket'],
      withCredentials: true,
      reconnection: true,
      auth: {
        clientType: 'director',
        ...(token ? { token } : {}),
      },
    });
    setDirectorSocket(socket);

    return () => {
      socket.disconnect();
      setDirectorSocket(null);
    };
  }, [isDisplayRoute, session]);

  async function handleLocaleChange(nextLocale: Locale) {
    setLocale(nextLocale);
    if (session) {
      try {
        const updated = await updateMyLocale(nextLocale);
        setSession(updated);
      } catch {
        // Keep local preference active even if server sync temporarily fails.
      }
    }
  }

  function handleAuthenticated(nextSession: SessionInfo) {
    setNeedsBootstrap(false);
    setSession(nextSession);
    setLocale(nextSession.user.locale);
    const preferredWorkspace = requestedWorkspaceFromQuery || nextSession.user.workspaceId;
    setSelectedWorkspaceId(preferredWorkspace);
    setActiveTab(nextSession.user.role === 'remote' ? 'remote' : 'songs');
    void refreshWorkspaces(preferredWorkspace);
  }

  async function handleSignOut() {
    await signOut();
    setSession(null);
    setWorkspaces([]);
    setSelectedWorkspaceId('');
  }

  const handleWorkspacesChanged = useCallback((next: WorkspaceSummary[]) => {
    setWorkspaces(next);
    setSelectedWorkspaceId((current) => {
      if (current && next.some((w) => w.id === current)) return current;
      return next.find((w) => w.isOwn)?.id ?? next[0]?.id ?? '';
    });
  }, []);

  const profile =
    location.pathname === '/display/stage'
      ? 'stage'
      : location.pathname === '/display/obs'
        ? 'obs'
        : location.pathname === '/display/lyrics' ||
            location.pathname === '/lyrics' ||
            location.pathname.startsWith('/lyrics/')
          ? 'lyrics'
          : 'main';
  if (isDisplayRoute) {
    return <DisplayPage initialProfile={profile} t={t} />;
  }

  const canManageUsers = session ? hasPermission(session.user.role, 'users:manage') : false;
  const canWriteLibrary = session ? hasPermission(session.user.role, 'library:write') : false;
  const canWriteSchedule = session ? hasPermission(session.user.role, 'schedule:write') : false;
  const canControlLive = session ? hasPermission(session.user.role, 'live:control') : false;
  const activeWorkspace: WorkspaceSummary | null =
    workspaces.find((w) => w.id === selectedWorkspaceId) ??
    (session
      ? {
          ...session.workspace,
          isOwn: true,
          sharedViaGroupIds: [],
          adminNames: [session.user.name],
          memberCount: 1,
        }
      : null);

  if (isRemoteRoute) {
    return (
      <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">{t.title}</h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">{t.remoteHeading}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            {session && workspaces.length > 1 && (
              <select
                aria-label={t.activeWorkspaceLabel}
                value={selectedWorkspaceId}
                onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                className="min-h-[40px] rounded-md border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label={t.language}
              value={locale}
              onChange={(e) => void handleLocaleChange(resolveLocale(e.target.value))}
              className="min-h-[40px] rounded-md border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-700"
            >
              <option value="it">IT</option>
              <option value="en">EN</option>
            </select>
            <a
              href="/"
              className="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium no-underline hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t.remoteBackToStudio}
            </a>
            {session && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="min-h-[40px] whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {t.signOut}
              </button>
            )}
          </div>
        </header>

        {loading ? (
          <p className="rounded-lg border border-slate-200 p-4 text-sm dark:border-slate-800">
            {t.loading}
          </p>
        ) : !session ? (
          <div className="mx-auto max-w-xl">
            {needsBootstrap ? (
              <BootstrapForm t={t} locale={locale} onAuthenticated={handleAuthenticated} />
            ) : (
              <AuthEntryCard t={t} locale={locale} onAuthenticated={handleAuthenticated} />
            )}
          </div>
        ) : activeWorkspace ? (
          <RemoteControlPanel
            t={t}
            workspaceId={activeWorkspace.id}
            workspaceName={activeWorkspace.name}
            allowRemoteControl={activeWorkspace.allowRemoteControl}
            userRole={session.user.role}
            canControlLive={canControlLive}
            socket={directorSocket}
          />
        ) : null}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="shrink-0">
          <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">{t.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            <span>{t.language}</span>
            <select
              aria-label={t.language}
              value={locale}
              onChange={(e) => void handleLocaleChange(resolveLocale(e.target.value))}
            >
              <option value="it">Italiano</option>
              <option value="en">English</option>
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span>{t.theme}</span>
            <select
              aria-label={t.theme}
              value={dark ? 'dark' : 'light'}
              onChange={(e) => setDark(e.target.value === 'dark')}
            >
              <option value="dark">{t.dark}</option>
              <option value="light">{t.light}</option>
            </select>
          </label>

          {session && (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t.signOut}
            </button>
          )}
        </div>
      </header>

      {loading ? (
        <p className="rounded-lg border border-slate-200 p-4 text-sm dark:border-slate-800">
          {t.loading}
        </p>
      ) : !session ? (
        <div className="mx-auto max-w-2xl">
          {needsBootstrap ? (
            <BootstrapForm t={t} locale={locale} onAuthenticated={handleAuthenticated} />
          ) : (
            <AuthEntryCard t={t} locale={locale} onAuthenticated={handleAuthenticated} />
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Workspace toolbar: Section switcher + active workspace selector */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div
              role="tablist"
              className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800/80"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'live'}
                onClick={() => setActiveTab('live')}
                className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === 'live'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.navLive}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'remote'}
                onClick={() => setActiveTab('remote')}
                className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === 'remote'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.navRemote}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'songs'}
                onClick={() => setActiveTab('songs')}
                className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === 'songs'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.navSongs}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'schedules'}
                onClick={() => setActiveTab('schedules')}
                className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === 'schedules'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.navSchedules}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'bible'}
                onClick={() => setActiveTab('bible')}
                className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === 'bible'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.navBible}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'media'}
                onClick={() => setActiveTab('media')}
                className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === 'media'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.navMedia}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'themes'}
                onClick={() => setActiveTab('themes')}
                className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === 'themes'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.navThemes}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'admin'}
                onClick={() => setActiveTab('admin')}
                className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === 'admin'
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.navAdmin}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm">
              {workspaces.length > 0 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="active-workspace-select"
                    className="text-xs font-medium text-slate-500 dark:text-slate-400"
                  >
                    {t.activeWorkspaceLabel}
                  </label>
                  {workspaces.length > 1 ? (
                    <select
                      id="active-workspace-select"
                      value={selectedWorkspaceId}
                      onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                    >
                      {workspaces.map((ws) => (
                        <option key={ws.id} value={ws.id}>
                          {ws.name} ({ws.isOwn ? t.ownWorkspaceBadge : t.sharedWorkspaceBadge})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-medium">{workspaces[0]!.name}</span>
                  )}
                </div>
              )}

              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>

              <span className="text-xs text-slate-600 dark:text-slate-300">
                {session.user.name} ({t.roles[session.user.role]})
              </span>
            </div>
          </div>

          {activeTab === 'live' && activeWorkspace ? (
            <LiveControlPanel
              t={t}
              workspaceId={activeWorkspace.id}
              workspaceName={activeWorkspace.name}
              canControlLive={canControlLive}
              socket={directorSocket}
            />
          ) : activeTab === 'remote' && activeWorkspace ? (
            <RemoteControlPanel
              t={t}
              workspaceId={activeWorkspace.id}
              workspaceName={activeWorkspace.name}
              allowRemoteControl={activeWorkspace.allowRemoteControl}
              userRole={session.user.role}
              canControlLive={canControlLive}
              socket={directorSocket}
            />
          ) : activeTab === 'songs' && activeWorkspace ? (
            <SongLibraryPanel
              t={t}
              workspaceId={activeWorkspace.id}
              workspaceName={activeWorkspace.name}
              canWrite={canWriteLibrary}
            />
          ) : activeTab === 'schedules' && activeWorkspace ? (
            <SchedulesPanel
              t={t}
              workspaceId={activeWorkspace.id}
              workspaceName={activeWorkspace.name}
              canWrite={canWriteSchedule}
            />
          ) : activeTab === 'bible' && activeWorkspace ? (
            <BiblePanel
              t={t}
              workspaceId={activeWorkspace.id}
              canWrite={canWriteLibrary}
              canWriteSchedule={canWriteSchedule}
              canControlLive={canControlLive}
              socket={directorSocket}
            />
          ) : activeTab === 'media' && activeWorkspace ? (
            <MediaPanel
              t={t}
              workspaceId={activeWorkspace.id}
              canWrite={canWriteLibrary}
              canWriteSchedule={canWriteSchedule}
              canControlLive={canControlLive}
              socket={directorSocket}
            />
          ) : activeTab === 'themes' && activeWorkspace ? (
            <ThemesPanel
              t={t}
              workspaceId={activeWorkspace.id}
              canWrite={canWriteLibrary}
            />
          ) : (
            <div className="space-y-6">
              <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">{t.sessionHeading}</h2>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                      {t.signedInAs}{' '}
                      <span className="font-medium text-slate-900 dark:text-white">
                        {session.user.name}
                      </span>{' '}
                      ({formatUserIdentifier(session.user)})
                    </p>
                  </div>
                  <p className="text-xs font-medium text-sky-700 dark:text-sky-300">
                    {t.roles[session.user.role]}
                    <span aria-hidden="true"> · </span>
                    {workspaces.length > 1 ? t.sharedWorkspaceBadge : t.privateIsolationBadge}
                  </p>
                </div>

                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  {t.roleDescriptions[session.user.role]}
                </p>

                <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {t.permissionsHeading}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-200">
                    {session.permissions.map((permission) => t.permissions[permission]).join(' · ')}
                  </p>
                </div>
              </section>

              {canManageUsers && activeWorkspace && (
                <>
                  <WorkspaceSharingPanel
                    t={t}
                    activeWorkspace={activeWorkspace}
                    onWorkspacesChanged={handleWorkspacesChanged}
                  />

                  <WorkspaceBackupPanel
                    t={t}
                    workspaceId={activeWorkspace.id}
                    workspaceName={activeWorkspace.name}
                    onRestored={() => void refreshWorkspaces(activeWorkspace.id)}
                  />

                  <UserManagementPanel
                    t={t}
                    currentUserId={session.user.id}
                    workspaceId={activeWorkspace.id}
                    workspaceName={activeWorkspace.name}
                    onUserListChanged={() => void refreshWorkspaces(activeWorkspace.id)}
                  />
                </>
              )}
            </div>
          )}
        </div>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span>
          {t.outputsHeading}: {t.outputsHint}
        </span>
        <nav className="flex flex-wrap gap-4 text-sm text-slate-700 dark:text-slate-200">
          <a href="/">{t.director}</a>
          <a
            href={
              activeWorkspace
                ? `/remote?workspace=${encodeURIComponent(activeWorkspace.id)}`
                : '/remote'
            }
          >
            {t.navRemote}
          </a>
          <a
            href={
              activeWorkspace
                ? `/display/main?workspace=${encodeURIComponent(activeWorkspace.id)}`
                : '/display/main'
            }
            target="_blank"
            rel="noreferrer"
          >
            {t.main}
          </a>
          <a
            href={
              activeWorkspace
                ? `/display/stage?workspace=${encodeURIComponent(activeWorkspace.id)}`
                : '/display/stage'
            }
            target="_blank"
            rel="noreferrer"
          >
            {t.stage}
          </a>
        </nav>
      </footer>
    </main>
  );
}
