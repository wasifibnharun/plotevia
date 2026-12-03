import { ChevronDown, ChevronUp, CheckCircle2, AlertCircle } from 'lucide-react';
import { usePlotLabStore } from '../app/store';
import { DataTable } from '../features/data/DataTable';

export function BottomDrawer() {
  const project = usePlotLabStore((s) => s.project);
  const derived = usePlotLabStore((s) => s.derived);
  const activeTableId = usePlotLabStore((s) => s.activeTableId);
  const activeSeriesId = usePlotLabStore((s) => s.activeSeriesId);
  const drawerOpen = usePlotLabStore((s) => s.drawerOpen);
  const setDrawerOpen = usePlotLabStore((s) => s.setDrawerOpen);

  const table = project.tables.find((t) => t.id === activeTableId) ?? project.tables[0];
  const series = project.series.find((s) => s.id === activeSeriesId) ?? project.series[0];
  const validation = series ? derived.validations.get(series.id) : undefined;

  return (
    <section
      aria-label="Data table and diagnostics"
      className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <div className="flex items-center justify-between px-4 py-1.5">
        <button
          type="button"
          onClick={() => setDrawerOpen(!drawerOpen)}
          aria-expanded={drawerOpen}
          className="inline-flex min-h-[34px] items-center gap-2 text-xs font-semibold text-[var(--text-primary)]"
        >
          {drawerOpen ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Data Table &amp; Diagnostics</span>
          {table && (
            <span className="font-normal text-[var(--text-muted)]">
              ({table.name}: {table.rows.length} rows)
            </span>
          )}
        </button>

        {validation && (
          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1 text-[var(--status-success)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {validation.points.length} valid
            </span>
            {validation.excluded.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[var(--status-warning)]">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {validation.excluded.length} excluded
              </span>
            )}
          </div>
        )}
      </div>

      {drawerOpen && (
        <div className="border-t border-[var(--border-subtle)] px-4 py-2">
          <DataTable />
        </div>
      )}
    </section>
  );
}
