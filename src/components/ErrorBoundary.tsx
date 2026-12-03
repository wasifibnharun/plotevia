import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Download, RotateCcw } from 'lucide-react';
import { PROJECT_FILE_EXTENSION } from '../config/brand';
import { serializeProject, type PlotLabProject } from '../domain/project';

interface ErrorBoundaryProps {
  areaName: string;
  getProjectSnapshot: () => PlotLabProject;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    void error;
    void info;
  }

  private handleDownloadSnapshot = () => {
    try {
      const project = this.props.getProjectSnapshot();
      const json = serializeProject(project);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `plotevia-recovery-${Date.now()}${PROJECT_FILE_EXTENSION}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Best-effort download
    }
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-xl border border-red-500/40 bg-[var(--bg-surface)] p-5 text-[var(--text-primary)]"
      >
        <div className="flex items-center gap-2 font-semibold text-[var(--status-error)]">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{this.props.areaName} encountered an error</span>
        </div>
        <p className="text-sm text-[var(--text-muted)]">
          {this.state.errorMessage} Your local browser autosave was not erased.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={this.handleDownloadSnapshot}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-medium text-[var(--accent-fg)]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download project snapshot
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm font-medium"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reload workspace
          </button>
        </div>
      </div>
    );
  }
}
