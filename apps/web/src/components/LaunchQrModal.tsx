import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  LAUNCH_LINK_TARGETS,
  type LaunchLinkTarget,
  type LiveLaunchLinksResponse,
} from '../../../../packages/contracts/src/index';
import type { Messages } from '../i18n';
import { apiFetch } from '../lib/auth-api';

interface LaunchQrModalProps {
  t: Messages;
  workspaceId: string;
  initialTarget: LaunchLinkTarget;
  onClose: () => void;
}

function isLoopbackBaseUrl(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.replace(/^\[|\]$/g, '').toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

export function LaunchQrModal({ t, workspaceId, initialTarget, onClose }: LaunchQrModalProps) {
  const [selectedTarget, setSelectedTarget] = useState<LaunchLinkTarget>(initialTarget);
  const [data, setData] = useState<LiveLaunchLinksResponse | null>(null);
  const [baseUrlInput, setBaseUrlInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadLinks = useCallback(
    async (baseUrlOverride?: string) => {
      setLoading(true);
      setErrorText(null);
      try {
        const params = new URLSearchParams({ workspaceId });
        if (baseUrlOverride && baseUrlOverride.trim().length > 0) {
          params.set('baseUrl', baseUrlOverride.trim());
        }
        const res = await apiFetch<LiveLaunchLinksResponse>(
          `/api/v1/live/launch-links?${params.toString()}`,
        );
        setData(res.data);
        setBaseUrlInput(res.data.baseUrl);
      } catch {
        setErrorText(baseUrlOverride ? t.qrInvalidBaseUrl : t.genericError);
      } finally {
        setLoading(false);
      }
    },
    [t.genericError, t.qrInvalidBaseUrl, workspaceId],
  );

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const targetLabels: Record<LaunchLinkTarget, string> = {
    remote: t.qrTargetRemote,
    main: t.qrTargetMain,
    stage: t.qrTargetStage,
    lyrics: t.qrTargetLyrics,
    obs: t.qrTargetObs,
  };

  const activeEntry = data?.links.find((entry) => entry.target === selectedTarget) ?? null;
  const showsLoopbackWarning = Boolean(activeEntry && isLoopbackBaseUrl(activeEntry.url));

  async function handleCopyUrl() {
    if (!activeEntry) return;
    try {
      await navigator.clipboard.writeText(activeEntry.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in non-secure origins.
    }
  }

  function handleDownloadSvg() {
    if (!activeEntry) return;
    const blob = new Blob([activeEntry.qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `cuelia-${activeEntry.target}-qr.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }

  function handleApplyBaseUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadLinks(baseUrlInput);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="launch-qr-modal-title"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="launch-qr-modal-title" className="text-base font-semibold">
              {t.qrModalTitle}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.qrModalDescription}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {t.qrClose}
          </button>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            {t.qrTargetLabel}
          </p>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t.qrTargetLabel}>
            {LAUNCH_LINK_TARGETS.map((target) => {
              const active = selectedTarget === target;
              return (
                <button
                  key={target}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedTarget(target);
                    setCopied(false);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'border border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
                  }`}
                >
                  {targetLabels[target]}
                </button>
              );
            })}
          </div>
        </div>

        {errorText && (
          <p
            role="alert"
            className="mt-3 rounded-md border border-red-400/50 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
          >
            {errorText}
          </p>
        )}

        {showsLoopbackWarning && (
          <p className="mt-3 rounded-md border border-amber-400/60 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            {t.qrLoopbackWarning}
          </p>
        )}

        <div className="mt-4 flex flex-col items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          {loading || !activeEntry ? (
            <div className="flex h-56 w-56 items-center justify-center rounded-xl bg-white text-xs text-slate-500">
              {t.loading}
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-white p-3 shadow-xs">
                <img
                  src={`data:image/svg+xml;utf8,${encodeURIComponent(activeEntry.qrSvg)}`}
                  alt={`${targetLabels[activeEntry.target]} QR Code`}
                  className="h-52 w-52"
                />
              </div>
              <code className="max-w-full break-all rounded-md bg-slate-200/70 px-2.5 py-1 text-center text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                {activeEntry.url}
              </code>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  {copied ? t.qrUrlCopied : t.qrCopyUrl}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  {t.qrDownloadSvg}
                </button>
                <a
                  href={activeEntry.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-md bg-slate-900 px-3 py-1.5 font-medium text-white no-underline hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  {t.qrOpenLink}
                </a>
              </div>
            </>
          )}
        </div>

        {selectedTarget === 'remote' && (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t.qrRemoteAuthHint}</p>
        )}

        <form onSubmit={handleApplyBaseUrl} className="mt-4 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <label
            htmlFor="qr-base-url-input"
            className="block text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            {t.qrBaseUrlLabel}
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="qr-base-url-input"
              type="url"
              value={baseUrlInput}
              onChange={(event) => setBaseUrlInput(event.target.value)}
              placeholder={t.qrBaseUrlPlaceholder}
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t.qrBaseUrlApply}
            </button>
          </div>
          {data && data.detectedLanUrls.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
              <span className="text-slate-500 dark:text-slate-400">{t.qrDetectedLanLabel}</span>
              {data.detectedLanUrls.map((lanUrl) => (
                <button
                  key={lanUrl}
                  type="button"
                  onClick={() => {
                    setBaseUrlInput(lanUrl);
                    void loadLinks(lanUrl);
                  }}
                  className="rounded border border-slate-300 px-2 py-0.5 font-mono text-[11px] hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {lanUrl}
                </button>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
