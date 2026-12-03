import { useState } from 'react';
import { AlertCircle, AlertTriangle, Check, Copy, HelpCircle } from 'lucide-react';
import { usePlotLabStore } from '../../app/store';
import {
  formatCenteredQuadraticEquation,
  formatCoefficientUnit,
  formatFitEquation,
  formatSignificant,
} from '../../domain/numerics';
import type { FitKind } from '../../domain/project';

export function FitPanel() {
  const project = usePlotLabStore((s) => s.project);
  const derived = usePlotLabStore((s) => s.derived);
  const activeSeriesId = usePlotLabStore((s) => s.activeSeriesId);
  const setActiveSeriesId = usePlotLabStore((s) => s.setActiveSeriesId);
  const commitProjectChange = usePlotLabStore((s) => s.commitProjectChange);
  const showToast = usePlotLabStore((s) => s.showToast);

  const [copied, setCopied] = useState(false);
  const [showMathHelp, setShowMathHelp] = useState(false);

  const series = project.series.find((s) => s.id === activeSeriesId) ?? project.series[0];
  if (!series) {
    return (
      <div className="text-sm text-[var(--text-muted)]">
        Add a series in the Series tab to configure regression analysis.
      </div>
    );
  }

  const validation = derived.validations.get(series.id);
  const fit = derived.fits.get(series.id);
  const sig = project.settings.significantDigits;
  const xUnit = project.chart.x.unit;
  const yUnit = project.chart.y.unit;

  const updateFit = (patch: Partial<typeof series.fit>) => {
    commitProjectChange((prev) => ({
      ...prev,
      series: prev.series.map((s) =>
        s.id === series.id ? { ...s, fit: { ...s.fit, ...patch } } : s,
      ),
    }));
  };

  const handleCopyEquation = async () => {
    if (!fit || !fit.ok) return;
    const useCentered =
      fit.kind === 'quadratic' &&
      fit.warnings.some((w) => w.code === 'raw-coefficient-sensitivity');
    const eq = useCentered ? formatCenteredQuadraticEquation(fit, sig) : formatFitEquation(fit, sig);
    const r2Part = fit.r2 === null ? 'R² = undefined (Y is constant)' : `R² = ${formatSignificant(fit.r2, sig)}`;
    const text = `${eq} (${r2Part})`;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      showToast('success', `Copied: ${text}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('info', `Equation: ${text}`);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="fit-series-select" className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Target Series
        </label>
        <button
          type="button"
          onClick={() => setShowMathHelp((v) => !v)}
          aria-expanded={showMathHelp}
          className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-[var(--accent)] hover:underline"
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Fit help
        </button>
      </div>

      <select
        id="fit-series-select"
        value={series.id}
        onChange={(e) => setActiveSeriesId(e.target.value)}
        className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-primary)]"
      >
        {project.series.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>

      {showMathHelp && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3 text-xs text-[var(--text-muted)] space-y-1.5">
          <p className="font-semibold text-[var(--text-primary)]">OLS Regression Notes</p>
          <p>
            <strong>Unweighted OLS:</strong> Minimizes vertical squared residuals on valid points. Mapped Y error bars are visual only and do not weight the fit.
          </p>
          <p>
            <strong>R²:</strong> Fraction of Y variance explained (1 − SSE/SST). Undefined when Y is constant.
          </p>
          <p>
            <strong>Coefficients:</strong> Centered arithmetic prevents cancellation on large-offset X data.
          </p>
        </div>
      )}

      <fieldset className="space-y-1.5">
        <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Regression Model
        </legend>
        <div className="grid grid-cols-3 gap-1.5">
          {(['none', 'linear', 'quadratic'] as FitKind[]).map((kind) => {
            const active = series.fit.kind === kind;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={active}
                data-testid={`fit-kind-${kind}`}
                onClick={() => updateFit({ kind })}
                className={`min-h-[40px] rounded-lg border px-2 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                }`}
              >
                {kind === 'none' ? 'None' : kind}
              </button>
            );
          })}
        </div>
      </fieldset>

      {series.fit.kind !== 'none' && (
        <div className="flex flex-col gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3">
          <label className="flex min-h-[32px] cursor-pointer items-center justify-between gap-2 text-xs font-medium">
            <span>Show fit curve on chart</span>
            <input
              type="checkbox"
              checked={series.fit.visible}
              onChange={(e) => updateFit({ visible: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
          <label className="flex min-h-[32px] cursor-pointer items-center justify-between gap-2 text-xs font-medium">
            <span>Show equation on chart</span>
            <input
              type="checkbox"
              checked={series.fit.showEquationOnChart}
              onChange={(e) => updateFit({ showEquationOnChart: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
        </div>
      )}

      {/* Results Card */}
      <div
        data-testid="fit-results-panel"
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3.5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Analysis Results
          </h3>
          {fit && fit.ok && (
            <button
              type="button"
              data-testid="copy-equation-btn"
              onClick={handleCopyEquation}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--status-success)]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-md bg-[var(--bg-surface)] p-2">
            <div className="text-[var(--text-muted)]">Valid points</div>
            <div data-testid="fit-valid-count" className="font-mono-tabular text-sm font-semibold">
              {validation?.points.length ?? 0}
            </div>
          </div>
          <div className="rounded-md bg-[var(--bg-surface)] p-2">
            <div className="text-[var(--text-muted)]">Excluded</div>
            <div data-testid="fit-excluded-count" className="font-mono-tabular text-sm font-semibold">
              {validation?.excluded.length ?? 0}
            </div>
          </div>
        </div>

        {validation && validation.replicateXCount > 0 && (
          <p className="text-xs text-[var(--text-muted)]">
            Includes {validation.replicateXCount} replicate X reading{validation.replicateXCount === 1 ? '' : 's'} (retained in fit).
          </p>
        )}

        {fit && !fit.ok && fit.reason !== 'none-selected' && (
          <div
            role="status"
            data-testid="fit-error-message"
            className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--status-error)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{fit.message}</span>
          </div>
        )}

        {fit && fit.ok && (
          <div className="space-y-2.5">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
              <div className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                Equation
              </div>
              <div data-testid="fit-equation" className="font-mono-tabular mt-1 break-all text-sm font-semibold">
                {formatFitEquation(fit, sig)}
              </div>
              {fit.kind === 'quadratic' &&
                fit.warnings.some((w) => w.code === 'raw-coefficient-sensitivity') && (
                  <div className="mt-2 border-t border-[var(--border-subtle)] pt-1.5">
                    <div className="text-[11px] text-[var(--text-muted)]">Centered form:</div>
                    <div className="font-mono-tabular break-all text-xs">
                      {formatCenteredQuadraticEquation(fit, sig)}
                    </div>
                  </div>
                )}
            </div>

            {fit.kind === 'linear' ? (
              <dl className="space-y-1.5 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Slope (m)</dt>
                  <dd data-testid="fit-slope" className="font-mono-tabular font-semibold text-right">
                    {formatSignificant(fit.slope, sig)}
                    {formatCoefficientUnit('slope', xUnit, yUnit)
                      ? ` ${formatCoefficientUnit('slope', xUnit, yUnit)}`
                      : ''}
                    {fit.seSlope !== null && (
                      <span className="ml-1 font-normal text-[var(--text-muted)]">
                        (± {formatSignificant(fit.seSlope, 3)} SE)
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Intercept (b)</dt>
                  <dd data-testid="fit-intercept" className="font-mono-tabular font-semibold text-right">
                    {formatSignificant(fit.intercept, sig)}
                    {formatCoefficientUnit('intercept', xUnit, yUnit)
                      ? ` ${formatCoefficientUnit('intercept', xUnit, yUnit)}`
                      : ''}
                    {fit.seIntercept !== null && (
                      <span className="ml-1 font-normal text-[var(--text-muted)]">
                        (± {formatSignificant(fit.seIntercept, 3)} SE)
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            ) : (
              <dl className="space-y-1.5 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">a (x²)</dt>
                  <dd className="font-mono-tabular font-semibold text-right">
                    {fit.a === null ? 'overflow' : formatSignificant(fit.a, sig)}
                    {formatCoefficientUnit('quad-a', xUnit, yUnit)
                      ? ` ${formatCoefficientUnit('quad-a', xUnit, yUnit)}`
                      : ''}
                    {fit.seA !== null && (
                      <span className="ml-1 font-normal text-[var(--text-muted)]">
                        (± {formatSignificant(fit.seA, 3)} SE)
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">b (x)</dt>
                  <dd className="font-mono-tabular font-semibold text-right">
                    {fit.b === null ? 'overflow' : formatSignificant(fit.b, sig)}
                    {formatCoefficientUnit('quad-b', xUnit, yUnit)
                      ? ` ${formatCoefficientUnit('quad-b', xUnit, yUnit)}`
                      : ''}
                    {fit.seB !== null && (
                      <span className="ml-1 font-normal text-[var(--text-muted)]">
                        (± {formatSignificant(fit.seB, 3)} SE)
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">c (const)</dt>
                  <dd className="font-mono-tabular font-semibold text-right">
                    {fit.c === null ? 'overflow' : formatSignificant(fit.c, sig)}
                    {formatCoefficientUnit('quad-c', xUnit, yUnit)
                      ? ` ${formatCoefficientUnit('quad-c', xUnit, yUnit)}`
                      : ''}
                    {fit.seC !== null && (
                      <span className="ml-1 font-normal text-[var(--text-muted)]">
                        (± {formatSignificant(fit.seC, 3)} SE)
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            )}

            <div className="flex items-baseline justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-xs">
              <span className="text-[var(--text-muted)]">R²</span>
              <span data-testid="fit-r2" className="font-mono-tabular font-semibold">
                {fit.r2 === null ? fit.r2Reason : formatSignificant(fit.r2, sig)}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="text-[var(--text-muted)]">Fit range</span>
              <span className="font-mono-tabular">
                [{formatSignificant(fit.xRange[0], sig)}, {formatSignificant(fit.xRange[1], sig)}]
                {xUnit ? ` ${xUnit}` : ''}
              </span>
            </div>

            {fit.warnings.map((w) => (
              <div
                key={w.code}
                className="flex items-start gap-1.5 rounded-md border border-amber-500/40 bg-[var(--bg-surface)] p-2 text-xs text-[var(--status-warning)]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{w.message}</span>
              </div>
            ))}
          </div>
        )}

        <p className="border-t border-[var(--border-subtle)] pt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
          Method: unweighted OLS; error bars not used in fit. Standard errors assume independent, constant-variance residuals.
        </p>
      </div>
    </div>
  );
}
