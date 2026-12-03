import { useRef } from 'react';
import { X } from 'lucide-react';
import { usePlotLabStore, type ModalKind } from '../app/store';
import { useDialogFocus } from '../hooks/useDialogFocus';
import {
  APP_NAME,
  APP_TAGLINE,
  APP_VERSION,
  LEGACY_PROJECT_FILE_EXTENSION,
  PRIVACY_STATEMENT,
  PROJECT_FILE_EXTENSION,
  REPO_URL,
} from '../config/brand';

export function InfoModal({ kind }: { kind: Extract<ModalKind, 'about' | 'privacy' | 'help' | 'license'> }) {
  const setModal = usePlotLabStore((s) => s.setModal);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogFocus(dialogRef, closeBtnRef);

  const titles = {
    about: `About ${APP_NAME}`,
    privacy: 'Privacy & Local Processing',
    help: 'Help & Keyboard Shortcuts',
    license: 'Open-Source License & Credits',
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h2 id="info-dialog-title" className="text-base font-semibold">
            {titles[kind]}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close dialog"
            onClick={() => setModal(null)}
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:border-[var(--accent)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 text-sm leading-relaxed text-[var(--text-muted)] space-y-3">
          {kind === 'about' && (
            <>
              <p className="text-[var(--text-primary)] font-semibold">
                {APP_NAME} v{APP_VERSION} — {APP_TAGLINE}
              </p>
              <p>
                An independent, free, zero-account browser scientific graphing workspace built for engineering students, educators, and researchers.
              </p>
              <p>
                Supports CSV/TSV/XLSX import, explicit column &amp; unit mapping, transparent row exclusions, numerically stable linear and quadratic OLS regression, error bars, and vector/raster figure export.
              </p>
              {REPO_URL && (
                <p>
                  Repository:{' '}
                  <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] underline">
                    {REPO_URL}
                  </a>
                </p>
              )}
            </>
          )}

          {kind === 'privacy' && (
            <>
              <p className="text-[var(--text-primary)]">{PRIVACY_STATEMENT}</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>No user accounts, sign-ups, or backend APIs.</li>
                <li>Strict Content-Security-Policy blocks third-party scripts and external network requests.</li>
                <li>Use <strong>Save</strong> to export durable <code>{PROJECT_FILE_EXTENSION}</code> backups (and reopen legacy <code>{LEGACY_PROJECT_FILE_EXTENSION}</code> files). Browser IndexedDB storage is origin-scoped—if you move to a new domain or device, export your project first and import it there.</li>
              </ul>
            </>
          )}

          {kind === 'help' && (
            <>
              <p className="font-semibold text-[var(--text-primary)]">Keyboard Shortcuts</p>
              <ul className="list-disc pl-5 space-y-1 font-mono-tabular text-xs">
                <li>Ctrl/Cmd + Z — Undo workspace change (preserves native undo inside text inputs)</li>
                <li>Ctrl/Cmd + Shift + Z or Ctrl + Y — Redo workspace change</li>
                <li>Ctrl/Cmd + S — Save {PROJECT_FILE_EXTENSION} project file (also opens legacy {LEGACY_PROJECT_FILE_EXTENSION} files)</li>
                <li>Escape — Close active modal dialog</li>
                <li>Table Grid — Arrow keys move between cells; Enter or F2 edits; Escape cancels</li>
              </ul>
              <p className="font-semibold text-[var(--text-primary)] pt-2">Scientific Notes &amp; Limits</p>
              <ul className="list-disc pl-5 space-y-1 text-xs">
                <li>Regressions use unweighted ordinary least squares on full-precision valid points.</li>
                <li>Mapped Y error bars are visual uncertainties only and do not weight the fit.</li>
                <li>Duplicate X readings are valid replicates and are always retained.</li>
                <li>Limits: CSV/XLSX ≤ 10 MB, Paste ≤ 5 MB, Project JSON ≤ 25 MB, 100k rows × 200 cols, 50k plotted points.</li>
              </ul>
            </>
          )}

          {kind === 'license' && (
            <>
              <p className="text-[var(--text-primary)] font-semibold">MIT License</p>
              <p>
                {APP_NAME} is open-source software licensed under the MIT License.
              </p>
              <p className="font-semibold text-[var(--text-primary)]">Key Open-Source Dependencies</p>
              <ul className="list-disc pl-5 space-y-1 text-xs">
                <li>React &amp; React DOM (MIT)</li>
                <li>Plotly.js basic partial bundle (MIT)</li>
                <li>Papa Parse (MIT), read-excel-file (MIT)</li>
                <li>Zustand (MIT), Zod (MIT), idb (ISC), Lucide Icons (ISC), TanStack Virtual (MIT)</li>
              </ul>
              <p className="text-xs">
                Full license texts and bundled third-party notices are distributed with the app:{' '}
                <a
                  href="/LICENSE.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[var(--accent)] underline underline-offset-2"
                >
                  LICENSE.txt
                </a>{' '}
                and{' '}
                <a
                  href="/THIRD_PARTY_NOTICES.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[var(--accent)] underline underline-offset-2"
                >
                  THIRD_PARTY_NOTICES.txt
                </a>
                .
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
