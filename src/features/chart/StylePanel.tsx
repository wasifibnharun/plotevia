import { useState } from 'react';
import { AlertCircle, HelpCircle, RotateCcw } from 'lucide-react';
import { usePlotLabStore } from '../../app/store';
import { MAX_NAME_CHARS, MAX_UNIT_CHARS } from '../../domain/limits';
import { parseNumericCell } from '../../domain/parsing';
import type { ChartTheme } from '../../domain/project';
import { validateLogAxisCompatibility } from '../../domain/validation';

export function StylePanel() {
  const project = usePlotLabStore((s) => s.project);
  const derived = usePlotLabStore((s) => s.derived);
  const commitProjectChange = usePlotLabStore((s) => s.commitProjectChange);
  const clearCoalesceKey = usePlotLabStore((s) => s.clearCoalesceKey);
  const applyChartThemePalette = usePlotLabStore((s) => s.applyChartThemePalette);
  const showToast = usePlotLabStore((s) => s.showToast);

  const [xMinDraft, setXMinDraft] = useState<string | null>(null);
  const [xMaxDraft, setXMaxDraft] = useState<string | null>(null);
  const [yMinDraft, setYMinDraft] = useState<string | null>(null);
  const [yMaxDraft, setYMaxDraft] = useState<string | null>(null);
  const [boundsError, setBoundsError] = useState<string | null>(null);
  const [showLogHelp, setShowLogHelp] = useState(false);

  const xLogCheck = validateLogAxisCompatibility(project, derived.validations, 'x');
  const yLogCheck = validateLogAxisCompatibility(project, derived.validations, 'y');

  const commitAxisBounds = (
    axisKey: 'x' | 'y',
    rawMin: string,
    rawMax: string,
  ) => {
    setBoundsError(null);
    const trimmedMin = rawMin.trim();
    const trimmedMax = rawMax.trim();

    let nextMin: number | null = null;
    let nextMax: number | null = null;

    if (trimmedMin !== '') {
      const parsed = parseNumericCell(trimmedMin, '.');
      if (!parsed.ok) {
        setBoundsError(`${axisKey.toUpperCase()} min must be a valid finite number.`);
        return;
      }
      nextMin = parsed.value;
    }
    if (trimmedMax !== '') {
      const parsed = parseNumericCell(trimmedMax, '.');
      if (!parsed.ok) {
        setBoundsError(`${axisKey.toUpperCase()} max must be a valid finite number.`);
        return;
      }
      nextMax = parsed.value;
    }

    if (nextMin !== null && nextMax !== null && nextMin >= nextMax) {
      setBoundsError(`${axisKey.toUpperCase()} min (${nextMin}) must be strictly less than max (${nextMax}).`);
      return;
    }

    const scale = project.chart[axisKey].scale;
    if (scale === 'log') {
      if ((nextMin !== null && nextMin <= 0) || (nextMax !== null && nextMax <= 0)) {
        setBoundsError(`${axisKey.toUpperCase()} log axis bounds must be strictly positive.`);
        return;
      }
    }

    commitProjectChange((prev) => ({
      ...prev,
      chart: {
        ...prev.chart,
        [axisKey]: { ...prev.chart[axisKey], min: nextMin, max: nextMax },
      },
    }));
  };

  const handleRestoreChartDefaults = () => {
    setBoundsError(null);
    setXMinDraft(null);
    setXMaxDraft(null);
    setYMinDraft(null);
    setYMaxDraft(null);
    commitProjectChange((prev) => ({
      ...prev,
      settings: { significantDigits: 6 },
      chart: {
        ...prev.chart,
        x: { ...prev.chart.x, scale: 'linear', min: null, max: null },
        y: { ...prev.chart.y, scale: 'linear', min: null, max: null },
        theme: 'lab-paper',
        legend: true,
        grid: true,
      },
    }));
    showToast('info', 'Restored default chart axes, grid, legend, and Lab Paper preset.');
  };

  return (
    <div className="space-y-4 text-xs">
      <div>
        <label htmlFor="style-chart-title" className="block font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Chart Title
        </label>
        <input
          id="style-chart-title"
          data-testid="style-chart-title"
          type="text"
          maxLength={400}
          value={project.chart.title}
          onChange={(e) => {
            const val = e.target.value;
            commitProjectChange(
              (prev) => ({
                ...prev,
                chart: { ...prev.chart, title: val },
              }),
              { coalesceKey: 'chart-title' },
            );
          }}
          onBlur={clearCoalesceKey}
          className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-sm"
        />
      </div>

      {/* X Axis */}
      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3">
        <div className="flex items-center justify-between">
          <span className="font-semibold uppercase tracking-wide text-[var(--text-muted)]">X Axis</span>
          <button
            type="button"
            onClick={() => setShowLogHelp((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-[var(--accent)] hover:underline"
          >
            <HelpCircle className="h-3 w-3" aria-hidden="true" />
            Scale help
          </button>
        </div>

        {showLogHelp && (
          <p className="rounded bg-[var(--bg-surface)] p-2 text-[11px] text-[var(--text-muted)]">
            Logarithmic scales require every plotted point on that axis (and any manual min/max) to be strictly &gt; 0.
          </p>
        )}

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label htmlFor="x-label-input" className="block text-[11px] text-[var(--text-muted)]">
              Label
            </label>
            <input
              id="x-label-input"
              data-testid="x-label-input"
              type="text"
              maxLength={MAX_NAME_CHARS}
              value={project.chart.x.label}
              onChange={(e) => {
                const val = e.target.value;
                commitProjectChange(
                  (prev) => ({
                    ...prev,
                    chart: { ...prev.chart, x: { ...prev.chart.x, label: val } },
                  }),
                  { coalesceKey: 'x-label' },
                );
              }}
              onBlur={clearCoalesceKey}
              className="mt-1 min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="x-unit-input" className="block text-[11px] text-[var(--text-muted)]">
              Unit
            </label>
            <input
              id="x-unit-input"
              data-testid="x-unit-input"
              type="text"
              maxLength={MAX_UNIT_CHARS}
              value={project.chart.x.unit}
              onChange={(e) => {
                const val = e.target.value;
                commitProjectChange(
                  (prev) => ({
                    ...prev,
                    chart: { ...prev.chart, x: { ...prev.chart.x, unit: val } },
                  }),
                  { coalesceKey: 'x-unit' },
                );
              }}
              onBlur={clearCoalesceKey}
              className="mt-1 min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="x-min-input" className="block text-[11px] text-[var(--text-muted)]">
              Min (auto if blank)
            </label>
            <input
              id="x-min-input"
              data-testid="x-min-input"
              type="text"
              value={xMinDraft ?? (project.chart.x.min === null ? '' : String(project.chart.x.min))}
              onChange={(e) => setXMinDraft(e.target.value)}
              onBlur={() => {
                if (xMinDraft !== null) {
                  commitAxisBounds(
                    'x',
                    xMinDraft,
                    xMaxDraft ?? (project.chart.x.max === null ? '' : String(project.chart.x.max)),
                  );
                  setXMinDraft(null);
                }
              }}
              className="font-mono-tabular mt-1 min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="x-max-input" className="block text-[11px] text-[var(--text-muted)]">
              Max (auto if blank)
            </label>
            <input
              id="x-max-input"
              data-testid="x-max-input"
              type="text"
              value={xMaxDraft ?? (project.chart.x.max === null ? '' : String(project.chart.x.max))}
              onChange={(e) => setXMaxDraft(e.target.value)}
              onBlur={() => {
                if (xMaxDraft !== null) {
                  commitAxisBounds(
                    'x',
                    xMinDraft ?? (project.chart.x.min === null ? '' : String(project.chart.x.min)),
                    xMaxDraft,
                  );
                  setXMaxDraft(null);
                }
              }}
              className="font-mono-tabular mt-1 min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span>Scale</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              aria-pressed={project.chart.x.scale === 'linear'}
              onClick={() =>
                commitProjectChange((prev) => ({
                  ...prev,
                  chart: { ...prev.chart, x: { ...prev.chart.x, scale: 'linear' } },
                }))
              }
              className={`min-h-[32px] rounded px-2.5 font-semibold ${
                project.chart.x.scale === 'linear'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              Linear
            </button>
            <button
              type="button"
              data-testid="x-scale-log-btn"
              disabled={!xLogCheck.allowed}
              aria-pressed={project.chart.x.scale === 'log'}
              onClick={() => {
                if (!xLogCheck.allowed) return;
                commitProjectChange((prev) => ({
                  ...prev,
                  chart: {
                    ...prev.chart,
                    x: {
                      ...prev.chart.x,
                      scale: 'log',
                      min: prev.chart.x.min !== null && prev.chart.x.min <= 0 ? null : prev.chart.x.min,
                      max: prev.chart.x.max !== null && prev.chart.x.max <= 0 ? null : prev.chart.x.max,
                    },
                  },
                }));
              }}
              className={`min-h-[32px] rounded px-2.5 font-semibold disabled:opacity-40 ${
                project.chart.x.scale === 'log'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              Log
            </button>
          </div>
        </div>
        {!xLogCheck.allowed && (
          <p className="text-[11px] text-[var(--status-warning)]">
            Log X disabled: {xLogCheck.nonPositiveCount} plotted value{xLogCheck.nonPositiveCount === 1 ? '' : 's'} ≤ 0.
          </p>
        )}
      </div>

      {/* Y Axis */}
      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3">
        <span className="block font-semibold uppercase tracking-wide text-[var(--text-muted)]">Y Axis</span>
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label htmlFor="y-label-input" className="block text-[11px] text-[var(--text-muted)]">
              Label
            </label>
            <input
              id="y-label-input"
              data-testid="y-label-input"
              type="text"
              maxLength={MAX_NAME_CHARS}
              value={project.chart.y.label}
              onChange={(e) => {
                const val = e.target.value;
                commitProjectChange(
                  (prev) => ({
                    ...prev,
                    chart: { ...prev.chart, y: { ...prev.chart.y, label: val } },
                  }),
                  { coalesceKey: 'y-label' },
                );
              }}
              onBlur={clearCoalesceKey}
              className="mt-1 min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="y-unit-input" className="block text-[11px] text-[var(--text-muted)]">
              Unit
            </label>
            <input
              id="y-unit-input"
              data-testid="y-unit-input"
              type="text"
              maxLength={MAX_UNIT_CHARS}
              value={project.chart.y.unit}
              onChange={(e) => {
                const val = e.target.value;
                commitProjectChange(
                  (prev) => ({
                    ...prev,
                    chart: { ...prev.chart, y: { ...prev.chart.y, unit: val } },
                  }),
                  { coalesceKey: 'y-unit' },
                );
              }}
              onBlur={clearCoalesceKey}
              className="mt-1 min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="y-min-input" className="block text-[11px] text-[var(--text-muted)]">
              Min (auto if blank)
            </label>
            <input
              id="y-min-input"
              data-testid="y-min-input"
              type="text"
              value={yMinDraft ?? (project.chart.y.min === null ? '' : String(project.chart.y.min))}
              onChange={(e) => setYMinDraft(e.target.value)}
              onBlur={() => {
                if (yMinDraft !== null) {
                  commitAxisBounds(
                    'y',
                    yMinDraft,
                    yMaxDraft ?? (project.chart.y.max === null ? '' : String(project.chart.y.max)),
                  );
                  setYMinDraft(null);
                }
              }}
              className="font-mono-tabular mt-1 min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="y-max-input" className="block text-[11px] text-[var(--text-muted)]">
              Max (auto if blank)
            </label>
            <input
              id="y-max-input"
              data-testid="y-max-input"
              type="text"
              value={yMaxDraft ?? (project.chart.y.max === null ? '' : String(project.chart.y.max))}
              onChange={(e) => setYMaxDraft(e.target.value)}
              onBlur={() => {
                if (yMaxDraft !== null) {
                  commitAxisBounds(
                    'y',
                    yMinDraft ?? (project.chart.y.min === null ? '' : String(project.chart.y.min)),
                    yMaxDraft,
                  );
                  setYMaxDraft(null);
                }
              }}
              className="font-mono-tabular mt-1 min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span>Scale</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              aria-pressed={project.chart.y.scale === 'linear'}
              onClick={() =>
                commitProjectChange((prev) => ({
                  ...prev,
                  chart: { ...prev.chart, y: { ...prev.chart.y, scale: 'linear' } },
                }))
              }
              className={`min-h-[32px] rounded px-2.5 font-semibold ${
                project.chart.y.scale === 'linear'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              Linear
            </button>
            <button
              type="button"
              data-testid="y-scale-log-btn"
              disabled={!yLogCheck.allowed}
              aria-pressed={project.chart.y.scale === 'log'}
              onClick={() => {
                if (!yLogCheck.allowed) return;
                commitProjectChange((prev) => ({
                  ...prev,
                  chart: {
                    ...prev.chart,
                    y: {
                      ...prev.chart.y,
                      scale: 'log',
                      min: prev.chart.y.min !== null && prev.chart.y.min <= 0 ? null : prev.chart.y.min,
                      max: prev.chart.y.max !== null && prev.chart.y.max <= 0 ? null : prev.chart.y.max,
                    },
                  },
                }));
              }}
              className={`min-h-[32px] rounded px-2.5 font-semibold disabled:opacity-40 ${
                project.chart.y.scale === 'log'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              Log
            </button>
          </div>
        </div>
        {!yLogCheck.allowed && (
          <p className="text-[11px] text-[var(--status-warning)]">
            Log Y disabled: {yLogCheck.nonPositiveCount} plotted value{yLogCheck.nonPositiveCount === 1 ? '' : 's'} ≤ 0.
          </p>
        )}
      </div>

      {boundsError && (
        <div
          role="alert"
          data-testid="axis-bounds-error"
          className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-[var(--bg-surface-2)] p-2.5 text-xs text-[var(--status-error)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{boundsError}</span>
        </div>
      )}

      {/* Appearance & Precision */}
      <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3">
        <div>
          <label htmlFor="style-chart-preset" className="block font-semibold text-[var(--text-muted)]">
            Chart Preset (used for exports)
          </label>
          <select
            id="style-chart-preset"
            data-testid="style-chart-preset"
            value={project.chart.theme}
            onChange={(e) => applyChartThemePalette(e.target.value as ChartTheme)}
            className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
          >
            <option value="lab-paper">Lab Paper (white paper)</option>
            <option value="modern-dark">Modern Dark (slate)</option>
            <option value="presentation">Presentation (bold)</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={project.chart.grid}
              onChange={(e) =>
                commitProjectChange((prev) => ({
                  ...prev,
                  chart: { ...prev.chart, grid: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Show grid
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={project.chart.legend}
              onChange={(e) =>
                commitProjectChange((prev) => ({
                  ...prev,
                  chart: { ...prev.chart, legend: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Show legend
          </label>
        </div>

        <div>
          <label htmlFor="sig-digits-range" className="block text-[11px] text-[var(--text-muted)]">
            Display significant digits: <span className="font-mono-tabular font-semibold">{project.settings.significantDigits}</span>
          </label>
          <input
            id="sig-digits-range"
            type="range"
            min={3}
            max={10}
            step={1}
            value={project.settings.significantDigits}
            onChange={(e) =>
              commitProjectChange((prev) => ({
                ...prev,
                settings: { significantDigits: Number(e.target.value) },
              }))
            }
            className="mt-1 w-full accent-[var(--accent)]"
          />
        </div>

        <button
          type="button"
          data-testid="restore-chart-defaults-btn"
          onClick={handleRestoreChartDefaults}
          className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium hover:border-[var(--accent)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Restore chart defaults
        </button>
      </div>
    </div>
  );
}
