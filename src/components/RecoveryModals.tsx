import { useRef, type ReactNode } from 'react';
import { AlertTriangle, Download, RotateCcw, Trash2 } from 'lucide-react';
import { usePlotLabStore } from '../app/store';
import { APP_NAME, LEGACY_PROJECT_FILE_EXTENSION, PROJECT_FILE_EXTENSION } from '../config/brand';
import { useDialogFocus } from '../hooks/useDialogFocus';

function RecoveryDialogShell({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(dialogRef);
  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      {children}
    </div>
  );
}

export function RecoveryModals() {
  const corruptAutosave = usePlotLabStore((s) => s.corruptAutosave);
  const recoverFromCorruptAutosave = usePlotLabStore((s) => s.recoverFromCorruptAutosave);
  const modal = usePlotLabStore((s) => s.modal);
  const pendingReplacement = usePlotLabStore((s) => s.pendingReplacement);
  const cancelPendingReplacement = usePlotLabStore((s) => s.cancelPendingReplacement);
  const confirmPendingReplacement = usePlotLabStore((s) => s.confirmPendingReplacement);
  const clearAllAutosaveData = usePlotLabStore((s) => s.clearAllAutosaveData);
  const setModal = usePlotLabStore((s) => s.setModal);

  if (corruptAutosave) {
    const handleDownloadRaw = () => {
      const blob = new Blob([corruptAutosave.rawText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `plotevia-corrupt-autosave-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
      <RecoveryDialogShell labelledBy="corrupt-autosave-title">
        <div className="w-full max-w-lg rounded-2xl border border-red-500/40 bg-[var(--bg-surface)] p-5 text-[var(--text-primary)] shadow-2xl space-y-4">
          <div className="flex items-center gap-2 text-[var(--status-error)]">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h2 id="corrupt-autosave-title" className="text-base font-semibold">
              Autosaved workspace could not be loaded
            </h2>
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            {corruptAutosave.message} {APP_NAME} preserved the raw autosave record in browser storage so nothing is lost.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="download-raw-autosave-btn"
              onClick={handleDownloadRaw}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download raw autosave
            </button>
            <button
              type="button"
              data-testid="try-previous-autosave-btn"
              onClick={() => void recoverFromCorruptAutosave('try-previous')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs font-semibold"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Try previous snapshot
            </button>
            <button
              type="button"
              data-testid="start-fresh-corrupt-btn"
              onClick={() => void recoverFromCorruptAutosave('start-fresh')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-500/40 px-3 py-2 text-xs font-semibold text-[var(--status-error)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Discard corrupt autosave &amp; start fresh
            </button>
          </div>
        </div>
      </RecoveryDialogShell>
    );
  }

  if (modal === 'snapshot-warning' && pendingReplacement) {
    return (
      <RecoveryDialogShell labelledBy="snapshot-warn-title">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center gap-2 text-[var(--status-warning)]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            <h2 id="snapshot-warn-title" className="text-base font-semibold">
              Backup snapshot unavailable
            </h2>
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            Browser storage could not save a recovery snapshot of your current edits before replacing the workspace. Proceed anyway?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={cancelPendingReplacement}
              className="min-h-[40px] rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void confirmPendingReplacement()}
              className="min-h-[40px] rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)]"
            >
              Proceed anyway
            </button>
          </div>
        </div>
      </RecoveryDialogShell>
    );
  }

  if (modal === 'clear-data') {
    return (
      <RecoveryDialogShell labelledBy="clear-data-title">
        <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center gap-2 text-[var(--status-error)]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            <h2 id="clear-data-title" className="text-base font-semibold">
              Clear local browser autosave?
            </h2>
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            This permanently deletes both the current and previous autosaved workspaces from IndexedDB on this device. Downloaded <code>{PROJECT_FILE_EXTENSION}</code> and <code>{LEGACY_PROJECT_FILE_EXTENSION}</code> files are not affected.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModal(null)}
              className="min-h-[40px] rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-clear-data-btn"
              onClick={() => void clearAllAutosaveData()}
              className="min-h-[40px] rounded-lg border border-red-500/40 bg-red-600 px-3 py-2 text-xs font-semibold text-white"
            >
              Clear browser data
            </button>
          </div>
        </div>
      </RecoveryDialogShell>
    );
  }

  return null;
}
