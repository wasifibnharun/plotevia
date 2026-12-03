import { useId, useMemo, useRef } from 'react';
import { AlertTriangle, Download, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { usePlotLabStore } from '../../app/store';
import { APP_NAME } from '../../config/brand';
import { formatFitEquation, formatSignificant } from '../../domain/numerics';
import { buildPlotlyFigure } from './plotlyAdapter';
import { PlotlyChart, type PlotlyChartHandle } from './PlotlyChart';

export function ChartFigure() {
  const project = usePlotLabStore((s) => s.project);
  const derived = usePlotLabStore((s) => s.derived);
  const updateChartRangesFromInteraction = usePlotLabStore((s) => s.updateChartRangesFromInteraction);
  const resetChartRanges = usePlotLabStore((s) => s.resetChartRanges);
  const setModal = usePlotLabStore((s) => s.setModal);

  const chartRef = useRef<PlotlyChartHandle | null>(null);
  const summaryId = useId();

  const fig = useMemo(
    () =>
      buildPlotlyFigure(project, derived.validations, derived.fits, {
        forExport: false,
        pointLimitExceeded: derived.pointLimit.exceedsLimit,
      }),
    [project, derived],
  );

  const hiddenPointsCount = useMemo(() => {
    const xMin = project.chart.x.min;
    const xMax = project.chart.x.max;
    const yMin = project.chart.y.min;
    const yMax = project.chart.y.max;
    if (xMin === null && xMax === null && yMin === null && yMax === null) return 0;

    let hidden = 0;
    for (const s of project.series) {
      if (!s.visible) continue;
      const val = derived.validations.get(s.id);
      if (!val) continue;
      for (const pt of val.points) {
        const outX = (xMin !== null && pt.x < xMin) || (xMax !== null && pt.x > xMax);
        const outY = (yMin !== null && pt.y < yMin) || (yMax !== null && pt.y > yMax);
        if (outX || outY) hidden++;
      }
    }
    return hidden;
  }, [project, derived]);

  const accessibleSummary = useMemo(() => {
    const sig = project.settings.significantDigits;
    const xTitle = `${project.chart.x.label}${project.chart.x.unit ? ` (${project.chart.x.unit})` : ''}`;
    const yTitle = `${project.chart.y.label}${project.chart.y.unit ? ` (${project.chart.y.unit})` : ''}`;
    const seriesParts = project.series
      .filter((s) => s.visible)
      .map((s) => {
        const val = derived.validations.get(s.id);
        const fit = derived.fits.get(s.id);
        const used = val?.points.length ?? 0;
        const excl = val?.excluded.length ?? 0;
        let fitText = 'no regression fit';
        if (fit && fit.ok && s.fit.kind !== 'none') {
          const eq = formatFitEquation(fit, sig);
          const r2 = fit.r2 === null ? 'R-squared undefined' : `R-squared ${formatSignificant(fit.r2, sig)}`;
          fitText = `${fit.kind} fit ${eq}, ${r2}`;
        }
        return `${s.name}: ${used} valid points, ${excl} excluded, ${fitText}`;
      });
    return `Chart titled ${project.chart.title || 'Untitled'}. X axis: ${xTitle}, ${project.chart.x.scale} scale. Y axis: ${yTitle}, ${project.chart.y.scale} scale. ${seriesParts.join('. ')}. Use the data table below for point-by-point keyboard navigation.`;
  }, [project, derived]);

  return (
    <section className="flex h-full min-h-0 flex-col gap-2" aria-label="Chart workspace">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <span className="font-medium text-[var(--text-primary)]">Preset:</span>
          <span className="capitalize">{project.chart.theme.replace('-', ' ')}</span>
          {fig.omittedLogFitCount > 0 && (
            <span className="inline-flex items-center gap-1 text-[var(--status-warning)]">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {fig.omittedLogFitCount} non-positive fit samples omitted on log Y axis
            </span>
          )}
        </div>

        <div role="toolbar" aria-label="Chart controls" className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => chartRef.current?.zoomBy(0.75)}
            className="inline-flex min-h-[44px] min-w-[44px] lg:min-h-[36px] lg:min-w-[36px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Zoom in</span>
          </button>
          <button
            type="button"
            onClick={() => chartRef.current?.zoomBy(1.33)}
            className="inline-flex min-h-[44px] min-w-[44px] lg:min-h-[36px] lg:min-w-[36px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Zoom out</span>
          </button>
          <button
            type="button"
            onClick={resetChartRanges}
            className="inline-flex min-h-[44px] min-w-[44px] lg:min-h-[36px] lg:min-w-[36px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Auto range</span>
          </button>
          <button
            type="button"
            onClick={() => setModal('export')}
            className="inline-flex min-h-[44px] min-w-[44px] lg:min-h-[36px] lg:min-w-[36px] items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-fg)]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {derived.pointLimit.exceedsLimit && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--status-error)]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Plotted points ({derived.pointLimit.totalUsedPoints.toLocaleString()}) exceed the{' '}
            {derived.pointLimit.limit.toLocaleString()}-point limit. {APP_NAME} never silently downsamples; hide a series or subset the dataset.
          </span>
        </div>
      )}

      {hiddenPointsCount > 0 && (
        <div
          role="status"
          data-testid="outside-range-notice"
          className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--status-warning)]"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {hiddenPointsCount} point{hiddenPointsCount === 1 ? '' : 's'} outside visible range (still used in fit).
          </span>
        </div>
      )}

      <figure
        tabIndex={0}
        aria-label={project.chart.title || 'Scientific XY chart'}
        aria-describedby={summaryId}
        className="relative h-[360px] lg:h-auto lg:flex-1 lg:min-h-[220px] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
      >
        <figcaption id={summaryId} className="sr-only">
          {accessibleSummary}
        </figcaption>
        {derived.pointLimit.exceedsLimit ? (
          <div
            data-testid="chart-point-limit-blocked"
            className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-[var(--text-muted)]"
          >
            <AlertTriangle className="h-6 w-6 text-[var(--status-error)]" aria-hidden="true" />
            <p className="font-semibold text-[var(--text-primary)]">
              Chart &amp; regression paused above {derived.pointLimit.limit.toLocaleString()} plotted points
            </p>
            <p className="max-w-md text-xs">
              Active series contain {derived.pointLimit.totalUsedPoints.toLocaleString()} valid points. Hide a series or subset your data before rendering or exporting figures.
            </p>
          </div>
        ) : (
          <PlotlyChart
            ref={chartRef}
            data={fig.data}
            layout={fig.layout}
            config={fig.config}
            xScale={project.chart.x.scale}
            yScale={project.chart.y.scale}
            onRangeChange={updateChartRangesFromInteraction}
            testId="main-plotly-chart"
            className="h-full w-full"
          />
        )}
      </figure>
    </section>
  );
}
