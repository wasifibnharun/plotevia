import { Plus, Trash2 } from 'lucide-react';
import { usePlotLabStore } from '../../app/store';
import {
  LAB_PAPER_PALETTE,
  MODERN_DARK_PALETTE,
  PRESENTATION_PALETTE,
  SERIES_MARKERS,
} from '../../domain/examples';
import { MAX_NAME_CHARS, MAX_SERIES } from '../../domain/limits';
import type { ErrorBarsConfig, MarkerShape } from '../../domain/project';

export function SeriesPanel() {
  const project = usePlotLabStore((s) => s.project);
  const activeSeriesId = usePlotLabStore((s) => s.activeSeriesId);
  const setActiveSeriesId = usePlotLabStore((s) => s.setActiveSeriesId);
  const commitProjectChange = usePlotLabStore((s) => s.commitProjectChange);
  const clearCoalesceKey = usePlotLabStore((s) => s.clearCoalesceKey);
  const addSeriesFromTable = usePlotLabStore((s) => s.addSeriesFromTable);
  const removeSeries = usePlotLabStore((s) => s.removeSeries);

  const series = project.series.find((s) => s.id === activeSeriesId) ?? project.series[0];
  const palette =
    project.chart.theme === 'modern-dark'
      ? MODERN_DARK_PALETTE
      : project.chart.theme === 'presentation'
        ? PRESENTATION_PALETTE
        : LAB_PAPER_PALETTE;

  const updateSeries = (
    id: string,
    fn: (s: (typeof project.series)[number]) => (typeof project.series)[number],
    coalesceKey?: string,
  ) => {
    commitProjectChange(
      (prev) => ({
        ...prev,
        series: prev.series.map((item) => (item.id === id ? fn(item) : item)),
      }),
      coalesceKey ? { coalesceKey } : undefined,
    );
  };

  const activeTable =
    project.tables.find((t) => t.id === series?.tableId) ?? project.tables[0];

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Series ({project.series.length}/{MAX_SERIES})
        </h2>
        <button
          type="button"
          data-testid="add-series-btn"
          disabled={project.series.length >= MAX_SERIES || project.tables.length === 0}
          onClick={() => addSeriesFromTable(activeTable?.id ?? project.tables[0]!.id)}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 font-medium hover:border-[var(--accent)] disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add series
        </button>
      </div>

      {/* Series list */}
      <div className="space-y-1.5">
        {project.series.map((s) => {
          const selected = s.id === series?.id;
          return (
            <div
              key={s.id}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                selected
                  ? 'border-[var(--accent)] bg-[var(--bg-surface-2)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveSeriesId(s.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 rounded-full border border-white/20"
                  style={{ backgroundColor: s.style.color }}
                />
                <span className="truncate font-semibold">{s.name}</span>
              </button>
              <input
                type="checkbox"
                aria-label={`Visible: ${s.name}`}
                checked={s.visible}
                onChange={(e) =>
                  updateSeries(s.id, (cur) => ({ ...cur, visible: e.target.checked }))
                }
                className="h-4 w-4 accent-[var(--accent)]"
              />
              {project.series.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove ${s.name}`}
                  onClick={() => removeSeries(s.id)}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--status-error)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {series && activeTable && (
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3">
          <div>
            <label htmlFor="series-name-input" className="block text-[11px] font-semibold text-[var(--text-muted)]">
              Series Name
            </label>
            <input
              id="series-name-input"
              data-testid="series-name-input"
              type="text"
              maxLength={MAX_NAME_CHARS}
              value={series.name}
              onChange={(e) => {
                const val = e.target.value;
                updateSeries(
                  series.id,
                  (cur) => ({ ...cur, name: val || 'Series' }),
                  `series-name:${series.id}`,
                );
              }}
              onBlur={clearCoalesceKey}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="series-table-select" className="block text-[11px] font-semibold text-[var(--text-muted)]">
                Table
              </label>
              <select
                id="series-table-select"
                value={series.tableId}
                onChange={(e) => {
                  const nextTbl = project.tables.find((t) => t.id === e.target.value);
                  if (!nextTbl) return;
                  updateSeries(series.id, (cur) => ({
                    ...cur,
                    tableId: nextTbl.id,
                    xColumn: 0,
                    yColumn: Math.min(1, Math.max(0, nextTbl.headers.length - 1)),
                    errorBars: { mode: 'none' },
                  }));
                }}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
              >
                {project.tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="series-x-col" className="block text-[11px] font-semibold text-[var(--text-muted)]">
                X Column
              </label>
              <select
                id="series-x-col"
                value={series.xColumn}
                onChange={(e) =>
                  updateSeries(series.id, (cur) => ({ ...cur, xColumn: Number(e.target.value) }))
                }
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
              >
                {activeTable.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="series-y-col" className="block text-[11px] font-semibold text-[var(--text-muted)]">
              Y Column
            </label>
            <select
              id="series-y-col"
              value={series.yColumn}
              onChange={(e) =>
                updateSeries(series.id, (cur) => ({ ...cur, yColumn: Number(e.target.value) }))
              }
              className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
            >
              {activeTable.headers.map((h, i) => (
                <option key={i} value={i}>
                  {h}
                </option>
              ))}
            </select>
          </div>

          {/* Error bar mapping */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2">
            <label htmlFor="series-err-mode" className="block text-[11px] font-semibold text-[var(--text-muted)]">
              Y Error Bars (visual only)
            </label>
            <select
              id="series-err-mode"
              data-testid="series-err-mode"
              value={series.errorBars.mode}
              onChange={(e) => {
                const mode = e.target.value as ErrorBarsConfig['mode'];
                const fallbackCol = Math.min(2, activeTable.headers.length - 1);
                const nextErr: ErrorBarsConfig =
                  mode === 'symmetric'
                    ? { mode: 'symmetric', column: fallbackCol }
                    : mode === 'asymmetric'
                      ? {
                          mode: 'asymmetric',
                          plusColumn: fallbackCol,
                          minusColumn: Math.min(3, activeTable.headers.length - 1),
                        }
                      : { mode: 'none' };
                updateSeries(series.id, (cur) => ({ ...cur, errorBars: nextErr }));
              }}
              className="min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
            >
              <option value="none">None</option>
              <option value="symmetric">Symmetric (±σ)</option>
              <option value="asymmetric">Asymmetric (+σ / −σ)</option>
            </select>

            {series.errorBars.mode === 'symmetric' && (
              <select
                aria-label="Symmetric uncertainty column"
                value={series.errorBars.column}
                onChange={(e) =>
                  updateSeries(series.id, (cur) => ({
                    ...cur,
                    errorBars: { mode: 'symmetric', column: Number(e.target.value) },
                  }))
                }
                className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
              >
                {activeTable.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            )}

            {series.errorBars.mode === 'asymmetric' && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Upper error column"
                  value={series.errorBars.plusColumn}
                  onChange={(e) =>
                    updateSeries(series.id, (cur) =>
                      cur.errorBars.mode === 'asymmetric'
                        ? {
                            ...cur,
                            errorBars: { ...cur.errorBars, plusColumn: Number(e.target.value) },
                          }
                        : cur,
                    )
                  }
                  className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
                >
                  {activeTable.headers.map((h, i) => (
                    <option key={i} value={i}>
                      +{h}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Lower error column"
                  value={series.errorBars.minusColumn}
                  onChange={(e) =>
                    updateSeries(series.id, (cur) =>
                      cur.errorBars.mode === 'asymmetric'
                        ? {
                            ...cur,
                            errorBars: { ...cur.errorBars, minusColumn: Number(e.target.value) },
                          }
                        : cur,
                    )
                  }
                  className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
                >
                  {activeTable.headers.map((h, i) => (
                    <option key={i} value={i}>
                      −{h}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Color & Marker */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2">
            <span className="block text-[11px] font-semibold text-[var(--text-muted)]">Color</span>
            <div className="flex flex-wrap gap-1.5">
              {palette.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  aria-pressed={series.style.color === c}
                  data-testid={`series-color-${c.replace('#', '')}`}
                  onClick={() =>
                    updateSeries(series.id, (cur) => ({
                      ...cur,
                      style: { ...cur.style, color: c },
                    }))
                  }
                  className={`h-7 w-7 rounded-full border-2 ${
                    series.style.color === c ? 'border-[var(--text-primary)] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="series-marker-select" className="block text-[11px] text-[var(--text-muted)]">
                  Marker
                </label>
                <select
                  id="series-marker-select"
                  value={series.style.marker}
                  onChange={(e) =>
                    updateSeries(series.id, (cur) => ({
                      ...cur,
                      style: { ...cur.style, marker: e.target.value as MarkerShape },
                    }))
                  }
                  className="mt-1 min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
                >
                  {SERIES_MARKERS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="series-marker-size" className="block text-[11px] text-[var(--text-muted)]">
                  Marker size ({series.style.markerSize}px)
                </label>
                <input
                  id="series-marker-size"
                  type="range"
                  min={3}
                  max={16}
                  step={1}
                  value={series.style.markerSize}
                  onChange={(e) =>
                    updateSeries(series.id, (cur) => ({
                      ...cur,
                      style: { ...cur.style, markerSize: Number(e.target.value) },
                    }))
                  }
                  className="mt-2.5 w-full accent-[var(--accent)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={series.style.showMarkers}
                  onChange={(e) =>
                    updateSeries(series.id, (cur) => ({
                      ...cur,
                      style: { ...cur.style, showMarkers: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                Markers
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={series.style.showLine}
                  onChange={(e) =>
                    updateSeries(series.id, (cur) => ({
                      ...cur,
                      style: { ...cur.style, showLine: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                Connect lines
              </label>
            </div>

            {series.style.showLine && (
              <div>
                <label htmlFor="series-line-width" className="block text-[11px] text-[var(--text-muted)]">
                  Line width ({series.style.lineWidth}px)
                </label>
                <input
                  id="series-line-width"
                  type="range"
                  min={0.5}
                  max={6}
                  step={0.5}
                  value={series.style.lineWidth}
                  onChange={(e) =>
                    updateSeries(series.id, (cur) => ({
                      ...cur,
                      style: { ...cur.style, lineWidth: Number(e.target.value) },
                    }))
                  }
                  className="mt-1 w-full accent-[var(--accent)]"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
