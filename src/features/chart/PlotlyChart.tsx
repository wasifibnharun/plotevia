import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type {
  PlotlyConfig,
  PlotlyHTMLElement,
  PlotlyLayout,
  PlotlyModule,
  PlotlyTrace,
} from 'plotly.js-basic-dist-min';
import { loadPlotly } from './loadPlotly';
import { plotlyRangeToDataRange } from './plotlyAdapter';

export interface PlotlyChartHandle {
  zoomBy: (factor: number) => void;
  getElement: () => HTMLDivElement | null;
}

interface PlotlyChartProps {
  data: PlotlyTrace[];
  layout: PlotlyLayout;
  config: PlotlyConfig;
  xScale: 'linear' | 'log';
  yScale: 'linear' | 'log';
  onRangeChange?: (xRange: [number, number] | null, yRange: [number, number] | null) => void;
  className?: string;
  testId?: string;
}

export const PlotlyChart = forwardRef<PlotlyChartHandle, PlotlyChartProps>(function PlotlyChart(
  { data, layout, config, xScale, yScale, onRangeChange, className, testId },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const plotlyRef = useRef<PlotlyModule | null>(null);
  const isUpdatingProgrammatically = useRef(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const onRangeChangeRef = useRef(onRangeChange);
  const xScaleRef = useRef(xScale);
  const yScaleRef = useRef(yScale);
  useEffect(() => {
    onRangeChangeRef.current = onRangeChange;
    xScaleRef.current = xScale;
    yScaleRef.current = yScale;
  }, [onRangeChange, xScale, yScale]);

  useImperativeHandle(ref, () => ({
    getElement: () => containerRef.current,
    zoomBy: (factor: number) => {
      const el = containerRef.current as PlotlyHTMLElement | null;
      const Plotly = plotlyRef.current;
      if (!el || !Plotly || !el._fullLayout) return;
      const xCur = el._fullLayout.xaxis?.range;
      const yCur = el._fullLayout.yaxis?.range;
      if (!xCur || !yCur || xCur.length < 2 || yCur.length < 2) return;

      const xSpan = xCur[1] - xCur[0];
      const ySpan = yCur[1] - yCur[0];
      const xCenter = (xCur[0] + xCur[1]) / 2;
      const yCenter = (yCur[0] + yCur[1]) / 2;

      const nextXPlotly: [number, number] = [
        xCenter - (xSpan * factor) / 2,
        xCenter + (xSpan * factor) / 2,
      ];
      const nextYPlotly: [number, number] = [
        yCenter - (ySpan * factor) / 2,
        yCenter + (ySpan * factor) / 2,
      ];

      const xData = plotlyRangeToDataRange(nextXPlotly, xScaleRef.current);
      const yData = plotlyRangeToDataRange(nextYPlotly, yScaleRef.current);
      if (xData && yData && onRangeChangeRef.current) {
        onRangeChangeRef.current(xData, yData);
      }
    },
  }));

  useEffect(() => {
    let active = true;
    const el = containerRef.current;
    if (!el) return;

    (async () => {
      try {
        const Plotly = await loadPlotly();
        if (!active || !containerRef.current) return;
        plotlyRef.current = Plotly;
        setReady(true);
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load plotting engine.');
        }
      }
    })();

    return () => {
      active = false;
      if (el && plotlyRef.current) {
        try {
          plotlyRef.current.purge(el);
        } catch {
          // Ignore purge errors on unmount
        }
      }
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current as PlotlyHTMLElement | null;
    const Plotly = plotlyRef.current;
    if (!ready || !el || !Plotly) return;

    let cancelled = false;
    isUpdatingProgrammatically.current = true;

    Plotly.react(el, data, layout, config)
      .then((gd) => {
        if (cancelled) return;
        isUpdatingProgrammatically.current = false;
        if (gd.removeAllListeners && gd.on) {
          gd.removeAllListeners('plotly_relayout');
          gd.on('plotly_relayout', (ev) => {
            if (isUpdatingProgrammatically.current || !onRangeChangeRef.current) return;
            const hasAxisChange =
              'xaxis.autorange' in ev ||
              'yaxis.autorange' in ev ||
              'xaxis.range[0]' in ev ||
              'xaxis.range[1]' in ev ||
              'yaxis.range[0]' in ev ||
              'yaxis.range[1]' in ev ||
              'xaxis.range' in ev ||
              'yaxis.range' in ev;
            if (!hasAxisChange) return;

            const autoX = ev['xaxis.autorange'] === true;
            const autoY = ev['yaxis.autorange'] === true;
            if (autoX || autoY) {
              onRangeChangeRef.current(null, null);
              return;
            }
            const x0 = ev['xaxis.range[0]'];
            const x1 = ev['xaxis.range[1]'];
            const y0 = ev['yaxis.range[0]'];
            const y1 = ev['yaxis.range[1]'];
            const xArr = Array.isArray(ev['xaxis.range']) ? ev['xaxis.range'] : null;
            const yArr = Array.isArray(ev['yaxis.range']) ? ev['yaxis.range'] : null;
            const fullX = gd._fullLayout?.xaxis?.range;
            const fullY = gd._fullLayout?.yaxis?.range;

            let nextX: [number, number] | null = null;
            let nextY: [number, number] | null = null;

            if (typeof x0 === 'number' && typeof x1 === 'number') {
              nextX = plotlyRangeToDataRange([x0, x1], xScaleRef.current);
            } else if (xArr && typeof xArr[0] === 'number' && typeof xArr[1] === 'number') {
              nextX = plotlyRangeToDataRange([xArr[0], xArr[1]], xScaleRef.current);
            } else if (fullX && fullX.length === 2) {
              nextX = plotlyRangeToDataRange(fullX, xScaleRef.current);
            }

            if (typeof y0 === 'number' && typeof y1 === 'number') {
              nextY = plotlyRangeToDataRange([y0, y1], yScaleRef.current);
            } else if (yArr && typeof yArr[0] === 'number' && typeof yArr[1] === 'number') {
              nextY = plotlyRangeToDataRange([yArr[0], yArr[1]], yScaleRef.current);
            } else if (fullY && fullY.length === 2) {
              nextY = plotlyRangeToDataRange(fullY, yScaleRef.current);
            }

            if (nextX || nextY) {
              onRangeChangeRef.current(nextX, nextY);
            }
          });
        }
      })
      .catch((err) => {
        isUpdatingProgrammatically.current = false;
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Chart render failed.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [ready, data, layout, config]);

  useEffect(() => {
    const el = containerRef.current;
    if (!ready || !el || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(() => {
      const Plotly = plotlyRef.current;
      if (!Plotly || !containerRef.current) return;
      if (config.staticPlot) return;
      isUpdatingProgrammatically.current = true;
      Plotly.relayout(containerRef.current, { autosize: true })
        .catch(() => {})
        .finally(() => {
          isUpdatingProgrammatically.current = false;
        });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready, config.staticPlot]);

  if (loadError) {
    return (
      <div role="alert" className="rounded-lg border border-red-500/40 p-4 text-sm text-[var(--status-error)]">
        Chart engine error: {loadError}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid={testId ?? 'plotly-chart'}
      className={className ?? 'h-full w-full min-h-[280px]'}
    >
      {!ready && (
        <div className="flex h-full min-h-[280px] items-center justify-center text-sm text-[var(--text-muted)]">
          Loading chart engine…
        </div>
      )}
    </div>
  );
});
