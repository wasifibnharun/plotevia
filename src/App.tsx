import { useEffect } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import { usePlotLabStore } from './app/store';
import { PROJECT_FILE_EXTENSION } from './config/brand';
import { BottomDrawer } from './components/BottomDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InfoModal } from './components/InfoModal';
import { LeftPanel } from './components/LeftPanel';
import { RecoveryModals } from './components/RecoveryModals';
import { TopBar } from './components/TopBar';
import { ChartFigure } from './features/chart/ChartFigure';
import { loadPlotly } from './features/chart/loadPlotly';
import { ExportDialog } from './features/export/ExportDialog';
import { ImportWizard } from './features/import/ImportWizard';
import { useMediaQuery } from './hooks/useMediaQuery';
import { useShortcuts } from './hooks/useShortcuts';

export function App() {
  const initializeApp = usePlotLabStore((s) => s.initializeApp);
  const flushAutosaveNow = usePlotLabStore((s) => s.flushAutosaveNow);
  const autosaveStatus = usePlotLabStore((s) => s.autosaveStatus);
  const autosaveError = usePlotLabStore((s) => s.autosaveError);
  const multiTabWarning = usePlotLabStore((s) => s.multiTabWarning);
  const restoredNotice = usePlotLabStore((s) => s.restoredNotice);
  const dismissRestoredNotice = usePlotLabStore((s) => s.dismissRestoredNotice);
  const previousAvailable = usePlotLabStore((s) => s.previousAvailable);
  const restorePreviousWorkspace = usePlotLabStore((s) => s.restorePreviousWorkspace);
  const startBlank = usePlotLabStore((s) => s.startBlank);
  const hasUserModified = usePlotLabStore((s) => s.hasUserModified);
  const modal = usePlotLabStore((s) => s.modal);
  const setModal = usePlotLabStore((s) => s.setModal);
  const toast = usePlotLabStore((s) => s.toast);
  const dismissToast = usePlotLabStore((s) => s.dismissToast);
  const activeTab = usePlotLabStore((s) => s.activeTab);
  const setActiveTab = usePlotLabStore((s) => s.setActiveTab);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  useShortcuts();

  useEffect(() => {
    if (isDesktop && activeTab === 'plot') {
      setActiveTab('fit');
    }
  }, [isDesktop, activeTab, setActiveTab]);

  useEffect(() => {
    void initializeApp();

    const onVisibilityOrHide = () => {
      const st = usePlotLabStore.getState();
      if (
        document.visibilityState === 'hidden' &&
        st.initialized &&
        st.corruptAutosave === null &&
        !st.autosavePaused &&
        st.autosaveStatus === 'saving'
      ) {
        void flushAutosaveNow();
      }
    };
    const onPageHide = () => {
      const st = usePlotLabStore.getState();
      if (
        st.initialized &&
        st.corruptAutosave === null &&
        !st.autosavePaused &&
        st.autosaveStatus === 'saving'
      ) {
        void flushAutosaveNow();
      }
    };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityOrHide);

    // S5: Idle prefetch of lazy Plotly chunk after first render
    const prefetch = () => {
      void loadPlotly();
    };
    let idleId: number | null = null;
    if ('requestIdleCallback' in window && typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(prefetch, { timeout: 1500 });
    } else {
      idleId = window.setTimeout(prefetch, 400);
    }

    return () => {
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityOrHide);
      if (idleId !== null) {
        if ('cancelIdleCallback' in window && typeof window.cancelIdleCallback === 'function') {
          window.cancelIdleCallback(idleId);
        } else {
          window.clearTimeout(idleId);
        }
      }
    };
  }, [initializeApp, flushAutosaveNow]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (autosaveStatus === 'error' && hasUserModified) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [autosaveStatus, hasUserModified]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modal !== null) {
        setModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, setModal]);

  const getProjectSnapshot = () => usePlotLabStore.getState().project;

  return (
    <ErrorBoundary areaName="Application shell" getProjectSnapshot={getProjectSnapshot}>
      <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:h-screen lg:overflow-hidden">
        <TopBar />

        {/* Autosave / Multi-tab / Recovery banners */}
        {autosaveStatus === 'error' && (
          <div
            role="status"
            data-testid="autosave-error-banner"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-red-500/40 bg-[var(--bg-surface)] px-4 py-2 text-xs text-[var(--status-error)]"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Autosave is off: {autosaveError ?? 'Storage unavailable'}. Use Save ({PROJECT_FILE_EXTENSION}) to keep your work.
              </span>
            </div>
          </div>
        )}

        {multiTabWarning && (
          <div
            role="status"
            data-testid="multitab-warning-banner"
            className="flex items-center gap-2 border-b border-amber-500/40 bg-[var(--bg-surface)] px-4 py-1.5 text-xs text-[var(--status-warning)]"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{multiTabWarning}</span>
          </div>
        )}

        {restoredNotice && (
          <div
            role="status"
            data-testid="restored-autosave-banner"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-1.5 text-xs"
          >
            <span>
              Restored autosave from {new Date(restoredNotice.savedAt).toLocaleString()}.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void startBlank()}
                className="underline hover:text-[var(--accent)]"
              >
                Start fresh
              </button>
              <button
                type="button"
                aria-label="Dismiss restore notice"
                onClick={dismissRestoredNotice}
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {previousAvailable && (
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-1 text-xs text-[var(--text-muted)]">
            <span>Previous workspace backup available locally.</span>
            <button
              type="button"
              data-testid="restore-previous-btn"
              onClick={() => void restorePreviousWorkspace()}
              className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Restore previous workspace
            </button>
          </div>
        )}

        {/* Main Workspace: Desktop 1 left panel + center plot; narrow viewports tabbed */}
        <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[290px_1fr]">
          {isDesktop && (
            <div className="min-h-0 overflow-hidden">
              <LeftPanel includePlotTab={false} />
            </div>
          )}

          <div className="flex min-h-0 flex-col lg:overflow-hidden">
            {!isDesktop && <LeftPanel includePlotTab={true} />}

            <div
              id={!isDesktop && activeTab === 'plot' ? 'panel-plot' : undefined}
              role={!isDesktop && activeTab === 'plot' ? 'tabpanel' : undefined}
              aria-labelledby={!isDesktop && activeTab === 'plot' ? 'tab-plot' : undefined}
              className={`min-h-0 flex-1 overflow-hidden p-3 sm:p-4 ${isDesktop || activeTab === 'plot' ? 'block' : 'hidden'}`}
            >
              <ErrorBoundary areaName="Chart renderer" getProjectSnapshot={getProjectSnapshot}>
                <ChartFigure />
              </ErrorBoundary>
            </div>

            <div className="shrink-0">
              <ErrorBoundary areaName="Data table" getProjectSnapshot={getProjectSnapshot}>
                <BottomDrawer />
              </ErrorBoundary>
            </div>
          </div>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs text-[var(--text-muted)]">
          <span>All data stays in your browser (local-only, no uploads).</span>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setModal('about')} className="hover:text-[var(--text-primary)] hover:underline">
              About
            </button>
            <button type="button" onClick={() => setModal('privacy')} className="hover:text-[var(--text-primary)] hover:underline">
              Privacy
            </button>
            <button type="button" onClick={() => setModal('help')} className="hover:text-[var(--text-primary)] hover:underline">
              Help
            </button>
            <button type="button" onClick={() => setModal('license')} className="hover:text-[var(--text-primary)] hover:underline">
              License
            </button>
            <button type="button" onClick={() => setModal('clear-data')} className="hover:text-[var(--text-primary)] hover:underline">
              Clear browser data
            </button>
          </div>
        </footer>

        {toast && (
          <div
            role="status"
            data-testid="app-toast"
            className="fixed bottom-10 right-4 z-50 flex max-w-sm items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs shadow-xl"
          >
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={dismissToast}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {modal === 'import' && (
          <ErrorBoundary areaName="Import wizard" getProjectSnapshot={getProjectSnapshot}>
            <ImportWizard />
          </ErrorBoundary>
        )}

        {modal === 'export' && (
          <ErrorBoundary areaName="Export dialog" getProjectSnapshot={getProjectSnapshot}>
            <ExportDialog />
          </ErrorBoundary>
        )}

        {(modal === 'about' || modal === 'privacy' || modal === 'help' || modal === 'license') && (
          <InfoModal kind={modal} />
        )}

        <RecoveryModals />
      </div>
    </ErrorBoundary>
  );
}
