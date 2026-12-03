import { useRef } from 'react';
import {
  Download,
  FilePlus2,
  FolderOpen,
  Moon,
  Redo2,
  Save,
  Sun,
  Undo2,
  Upload,
} from 'lucide-react';
import { usePlotLabStore } from '../app/store';
import {
  APP_NAME,
  LEGACY_PROJECT_FILE_EXTENSION,
  PROJECT_FILE_ACCEPT,
  PROJECT_FILE_EXTENSION,
} from '../config/brand';
import { sanitizeExportFilename } from '../domain/csv';
import { MAX_PROJECT_BYTES } from '../domain/limits';
import { parseProjectJson, serializeProject } from '../domain/project';

export function TopBar() {
  const project = usePlotLabStore((s) => s.project);
  const pastCount = usePlotLabStore((s) => s.past.length);
  const futureCount = usePlotLabStore((s) => s.future.length);
  const uiTheme = usePlotLabStore((s) => s.uiTheme);
  const autosaveStatus = usePlotLabStore((s) => s.autosaveStatus);

  const commitProjectChange = usePlotLabStore((s) => s.commitProjectChange);
  const clearCoalesceKey = usePlotLabStore((s) => s.clearCoalesceKey);
  const undo = usePlotLabStore((s) => s.undo);
  const redo = usePlotLabStore((s) => s.redo);
  const toggleUiTheme = usePlotLabStore((s) => s.toggleUiTheme);
  const startBlank = usePlotLabStore((s) => s.startBlank);
  const openParsedProject = usePlotLabStore((s) => s.openParsedProject);
  const setModal = usePlotLabStore((s) => s.setModal);
  const showToast = usePlotLabStore((s) => s.showToast);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveProject = () => {
    try {
      const json = serializeProject(project);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${sanitizeExportFilename(project.name)}${PROJECT_FILE_EXTENSION}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('success', `Saved ${PROJECT_FILE_EXTENSION} project file.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to save project.');
    }
  };

  const handleOpenFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_PROJECT_BYTES) {
      showToast(
        'error',
        `Project file "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB (limit 25 MB). Workspace unchanged.`,
      );
      return;
    }
    try {
      const text = await file.text();
      const res = parseProjectJson(text, file.size);
      if (!res.ok) {
        showToast('error', `${res.message} Active workspace unchanged.`);
        return;
      }
      await openParsedProject(res.project);
    } catch {
      showToast('error', 'Could not read selected project file. Active workspace unchanged.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 sm:px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="" className="h-7 w-7 shrink-0" />
          <span className="text-base font-bold tracking-tight">{APP_NAME}</span>
        </div>

        <label htmlFor="project-name-input" className="sr-only">
          Project name
        </label>
        <input
          id="project-name-input"
          type="text"
          value={project.name}
          maxLength={160}
          onChange={(e) => {
            const val = e.target.value;
            commitProjectChange(
              (prev) => ({
                ...prev,
                name: val || 'Untitled experiment',
              }),
              { coalesceKey: 'project-name' },
            );
          }}
          onBlur={clearCoalesceKey}
          className="min-h-[38px] w-36 rounded-lg border border-transparent bg-[var(--bg-surface-2)] px-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-subtle)] focus:border-[var(--accent)] sm:w-56"
        />

        <span
          data-testid="autosave-status"
          className="hidden text-xs text-[var(--text-muted)] md:inline-block"
        >
          {autosaveStatus === 'saving'
            ? 'Saving…'
            : autosaveStatus === 'saved'
              ? 'Saved locally'
              : autosaveStatus === 'error'
                ? 'Autosave off'
                : autosaveStatus === 'paused'
                  ? 'Autosave paused'
                  : 'Local only'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          disabled={pastCount === 0}
          onClick={undo}
          className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs font-medium disabled:opacity-40 hover:border-[var(--accent)]"
        >
          <Undo2 className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Redo"
          title="Redo (Ctrl+Y)"
          disabled={futureCount === 0}
          onClick={redo}
          className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs font-medium disabled:opacity-40 hover:border-[var(--accent)]"
        >
          <Redo2 className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Import"
          title="Import data"
          onClick={() => setModal('import')}
          className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs font-medium hover:border-[var(--accent)]"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Import</span>
        </button>

        <button
          type="button"
          aria-label="New"
          title="New blank project"
          onClick={() => void startBlank()}
          className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs font-medium hover:border-[var(--accent)]"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span className="hidden lg:inline">New</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept={PROJECT_FILE_ACCEPT}
          aria-label={`Open ${APP_NAME} project file`}
          className="sr-only"
          data-testid="open-project-file-input"
          onChange={(e) => void handleOpenFile(e.target.files?.[0])}
        />
        <button
          type="button"
          aria-label="Open"
          title={`Open ${PROJECT_FILE_EXTENSION} or legacy ${LEGACY_PROJECT_FILE_EXTENSION} project`}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs font-medium hover:border-[var(--accent)]"
        >
          <FolderOpen className="h-4 w-4" aria-hidden="true" />
          <span className="hidden lg:inline">Open</span>
        </button>

        <button
          type="button"
          aria-label="Save"
          title={`Save ${PROJECT_FILE_EXTENSION} (Ctrl+S)`}
          data-testid="save-project-btn"
          onClick={handleSaveProject}
          className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs font-medium hover:border-[var(--accent)]"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span className="hidden lg:inline">Save</span>
        </button>

        <button
          type="button"
          aria-label={uiTheme === 'dark' ? 'Switch to light UI' : 'Switch to dark UI'}
          title={uiTheme === 'dark' ? 'Switch to light UI' : 'Switch to dark UI'}
          data-testid="ui-theme-toggle"
          onClick={toggleUiTheme}
          className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs font-medium hover:border-[var(--accent)]"
        >
          {uiTheme === 'dark' ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="topbar-export-btn"
          onClick={() => setModal('export')}
          className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}
