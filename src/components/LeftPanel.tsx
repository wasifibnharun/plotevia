import { useRef, type KeyboardEvent } from 'react';
import { FilePlus2, FlaskConical, Upload } from 'lucide-react';
import { usePlotLabStore, type PanelTab } from '../app/store';
import { EXAMPLE_REGISTRY, type ExampleId } from '../domain/examples';
import { FitPanel } from '../features/analysis/FitPanel';
import { SeriesPanel } from '../features/chart/SeriesPanel';
import { StylePanel } from '../features/chart/StylePanel';

const DESKTOP_TABS: Array<{ id: PanelTab; label: string }> = [
  { id: 'data', label: 'Data' },
  { id: 'series', label: 'Series' },
  { id: 'fit', label: 'Fit' },
  { id: 'style', label: 'Style' },
];

export function LeftPanel({ includePlotTab = false }: { includePlotTab?: boolean }) {
  const activeTab = usePlotLabStore((s) => s.activeTab);
  const setActiveTab = usePlotLabStore((s) => s.setActiveTab);
  const loadExample = usePlotLabStore((s) => s.loadExample);
  const startBlank = usePlotLabStore((s) => s.startBlank);
  const setModal = usePlotLabStore((s) => s.setModal);

  const tabs = includePlotTab ? [{ id: 'plot' as PanelTab, label: 'Plot' }, ...DESKTOP_TABS] : DESKTOP_TABS;
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (idx + 1) % tabs.length;
      setActiveTab(tabs[next]!.id);
      tabRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (idx - 1 + tabs.length) % tabs.length;
      setActiveTab(tabs[prev]!.id);
      tabRefs.current[prev]?.focus();
    }
  };

  return (
    <aside
      className={
        includePlotTab
          ? 'flex flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]'
          : 'flex h-full min-h-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]'
      }
    >
      <div
        role="tablist"
        aria-label="Workspace controls"
        className="grid border-b border-[var(--border-subtle)] bg-[var(--bg-surface-2)]"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((tab, idx) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              id={`tab-${tab.id}`}
              aria-controls={`panel-${tab.id}`}
              data-testid={`panel-tab-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] border-b-2 px-2 py-2 text-xs font-semibold transition-colors ${
                selected
                  ? 'border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--accent)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {!(includePlotTab && activeTab === 'plot') && (
        <div
          role="tabpanel"
          id={`panel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
          className="min-h-0 flex-1 overflow-y-auto p-3.5"
        >
          {activeTab === 'data' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Import or Create
                </h2>
                <button
                  type="button"
                  onClick={() => setModal('import')}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)]"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Paste or Import CSV / XLSX
                </button>
                <button
                  type="button"
                  onClick={() => void startBlank()}
                  className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs font-medium hover:border-[var(--accent)]"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  Start blank table
                </button>
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  Bundled Examples
                </h2>
                <div className="space-y-2">
                  {(Object.keys(EXAMPLE_REGISTRY) as ExampleId[]).map((id) => {
                    const ex = EXAMPLE_REGISTRY[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        data-testid={`load-example-${id}`}
                        onClick={() => void loadExample(id)}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-2.5 text-left hover:border-[var(--accent)]"
                      >
                        <div className="text-xs font-semibold text-[var(--text-primary)]">{ex.title}</div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{ex.subtitle}</div>
                        <div className="font-mono-tabular mt-1 text-[11px] text-[var(--accent)]">
                          {ex.expectedSummary}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'series' && <SeriesPanel />}

          {activeTab === 'fit' && <FitPanel />}

          {activeTab === 'style' && <StylePanel />}
        </div>
      )}
    </aside>
  );
}
