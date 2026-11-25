import { useState, type FormEvent } from 'react';
import type { Locale, SessionInfo } from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import {
  ApiError,
  bootstrapAdmin,
  registerIsolatedAdmin,
  signInWithIdentifier,
} from '../lib/auth-api';

interface AdminSetupFormProps {
  t: Messages;
  locale: Locale;
  mode: 'bootstrap' | 'register';
  onAuthenticated: (session: SessionInfo) => void;
}

function AdminSetupForm({ t, locale, mode, onAuthenticated }: AdminSetupFormProps) {
  const [workspaceName, setWorkspaceName] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const prefix = mode === 'bootstrap' ? 'bootstrap' : 'register-admin';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    if (!trimmedUsername && !trimmedEmail) {
      setError(t.identityRequiredError);
      return;
    }

    if (password !== confirmPassword) {
      setError(t.passwordMismatch);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name,
        ...(trimmedUsername ? { username: trimmedUsername } : {}),
        ...(trimmedEmail ? { email: trimmedEmail } : {}),
        password,
        locale,
        ...(workspaceName.trim() ? { workspaceName: workspaceName.trim() } : {}),
      };
      const session =
        mode === 'bootstrap'
          ? await bootstrapAdmin(payload)
          : await registerIsolatedAdmin(payload);
      onAuthenticated(session);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'USERNAME_EXISTS') {
        setError(t.usernameExistsError);
      } else if (err instanceof ApiError && err.code === 'EMAIL_EXISTS') {
        setError(t.emailExistsError);
      } else {
        setError(t.genericError);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-4">
      <div className="space-y-1">
        <label htmlFor={`${prefix}-workspace`} className="block text-sm font-medium">
          {t.workspaceNameLabel}
        </label>
        <input
          id={`${prefix}-workspace`}
          type="text"
          maxLength={80}
          placeholder={t.workspaceNamePlaceholder}
          value={workspaceName}
          onChange={(e) => setWorkspaceName(e.target.value)}
          className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={`${prefix}-name`} className="block text-sm font-medium">
          {t.nameLabel}
        </label>
        <input
          id={`${prefix}-name`}
          type="text"
          required
          minLength={2}
          maxLength={80}
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
        />
      </div>

      <div className="space-y-1">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={`${prefix}-username`} className="block text-sm font-medium">
              {t.usernameLabel}
            </label>
            <input
              id={`${prefix}-username`}
              type="text"
              minLength={3}
              maxLength={32}
              autoComplete="username"
              placeholder={t.usernamePlaceholder}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${prefix}-email`} className="block text-sm font-medium">
              {t.emailOptionalLabel}
            </label>
            <input
              id={`${prefix}-email`}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
            />
          </div>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t.usernameHint}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${prefix}-password`} className="block text-sm font-medium">
            {t.passwordLabel}
          </label>
          <input
            id={`${prefix}-password`}
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
          />
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.passwordHint}</p>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${prefix}-confirm`} className="block text-sm font-medium">
            {t.confirmPasswordLabel}
          </label>
          <input
            id={`${prefix}-confirm`}
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-red-400/50 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
      >
        {mode === 'bootstrap' ? t.bootstrapSubmit : t.registerAdminSubmit}
      </button>
    </form>
  );
}

interface BootstrapFormProps {
  t: Messages;
  locale: Locale;
  onAuthenticated: (session: SessionInfo) => void;
}

export function BootstrapForm({ t, locale, onAuthenticated }: BootstrapFormProps) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-xl font-semibold">{t.bootstrapTitle}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.bootstrapDescription}</p>
      <AdminSetupForm
        t={t}
        locale={locale}
        mode="bootstrap"
        onAuthenticated={onAuthenticated}
      />
    </section>
  );
}

interface AuthEntryCardProps {
  t: Messages;
  locale: Locale;
  onAuthenticated: (session: SessionInfo) => void;
}

export function AuthEntryCard({ t, locale, onAuthenticated }: AuthEntryCardProps) {
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await signInWithIdentifier({ identifier, password });
      onAuthenticated(session);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 400)) {
        setError(t.invalidCredentials);
      } else {
        setError(t.genericError);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div
        role="tablist"
        className="mb-5 flex gap-2 border-b border-slate-200 pb-3 dark:border-slate-700"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'signin'}
          onClick={() => setTab('signin')}
          className={
            tab === 'signin'
              ? 'rounded-md bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white dark:bg-sky-500 dark:text-slate-950'
              : 'rounded-md border border-slate-300 px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800'
          }
        >
          {t.signInTab}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'register'}
          onClick={() => setTab('register')}
          className={
            tab === 'register'
              ? 'rounded-md bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white dark:bg-sky-500 dark:text-slate-950'
              : 'rounded-md border border-slate-300 px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800'
          }
        >
          {t.newAdminTab}
        </button>
      </div>

      {tab === 'signin' ? (
        <div>
          <h2 className="text-xl font-semibold">{t.signInTitle}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.signInDescription}</p>

          <form onSubmit={handleSignIn} className="mt-5 space-y-4">
            <div className="space-y-1">
              <label htmlFor="signin-email" className="block text-sm font-medium">
                {t.identifierLabel}
              </label>
              <input
                id="signin-email"
                type="text"
                required
                autoComplete="username"
                placeholder={t.identifierPlaceholder}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="signin-password" className="block text-sm font-medium">
                {t.passwordLabel}
              </label>
              <input
                id="signin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-md border border-red-400/50 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {t.signInSubmit}
            </button>
          </form>
        </div>
      ) : (
        <div>
          <h2 className="text-xl font-semibold">{t.registerAdminTitle}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {t.registerAdminDescription}
          </p>
          <AdminSetupForm
            t={t}
            locale={locale}
            mode="register"
            onAuthenticated={onAuthenticated}
          />
        </div>
      )}
    </section>
  );
}
