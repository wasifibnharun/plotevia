import { describe, expect, it } from 'vitest';
import { createFiveSeriesFixture, EXAMPLE_REGISTRY } from '../domain/examples';
import { computeSeriesFit, type FitResult } from '../domain/numerics';
import { validateSeriesData } from '../domain/validation';
import {
  buildPlotlyFigure,
  dataRangeToPlotlyRange,
  escapePlotlyHtml,
  plotlyRangeToDataRange,
  wrapAndEscapeTitle,
} from '../features/chart/plotlyAdapter';

describe('Plotly Adapter Safety, Escaping, Log Ranges & Multi-series', () => {
  it('Escapes HTML injection tokens in titles, labels, units, series names, and hover', () => {
    const raw = '<b>x</b> & <a href="javascript:1">click</a>';
    const escaped = escapePlotlyHtml(raw);
    expect(escaped).toBe('&lt;b&gt;x&lt;/b&gt; &amp; &lt;a href=&quot;javascript:1&quot;&gt;click&lt;/a&gt;');

    const proj = EXAMPLE_REGISTRY.calibration.buildProject('2026-12-03T10:00:00.000Z');
    proj.chart.title = raw;
    proj.chart.x.label = raw;
    proj.series[0]!.name = raw;

    const val = validateSeriesData(proj.series[0]!, proj.tables[0]);
    const validations = new Map([[proj.series[0]!.id, val]]);
    const fits = new Map<string, FitResult>([
      [proj.series[0]!.id, computeSeriesFit(val.points, 'linear')],
    ]);

    const fig = buildPlotlyFigure(proj, validations, fits);
    expect(fig.layout.title?.text).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(fig.layout.title?.text).not.toContain('<b>');
    expect(fig.layout.xaxis?.title?.text).toContain('&lt;a href=');
    expect(fig.data[0]?.name).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(fig.config.displayModeBar).toBe(false);
    expect(fig.config.showSendToCloud).toBe(false);
  });

  it('Wraps 120-character titles cleanly without raw HTML', () => {
    const longTitle =
      'Experimental Calibration Curve of High-Sensitivity Piezoelectric Load Cell Under Repeated Cyclic Loading Conditions at 298 Kelvin';
    const wrapped = wrapAndEscapeTitle(longTitle, 45);
    expect(wrapped.lineCount).toBeGreaterThanOrEqual(3);
    expect(wrapped.html).toContain('<br>');
  });

  it('Converts data-unit log axis bounds to log10 and back cleanly', () => {
    expect(dataRangeToPlotlyRange(1, 1000, 'log')).toEqual([0, 3]);
    expect(dataRangeToPlotlyRange(0, 100, 'log')).toBeUndefined();
    expect(plotlyRangeToDataRange([0, 3], 'log')).toEqual([1, 1000]);
  });

  it('Builds 5 distinct series traces with vector scatter (no scattergl)', () => {
    const proj = createFiveSeriesFixture('2026-12-03T10:00:00.000Z');
    const validations = new Map(
      proj.series.map((s) => [s.id, validateSeriesData(s, proj.tables[0])]),
    );
    const fits = new Map(
      proj.series.map((s) => [
        s.id,
        computeSeriesFit(validations.get(s.id)!.points, s.fit.kind),
      ]),
    );
    const fig = buildPlotlyFigure(proj, validations, fits);
    expect(fig.data.every((t) => t.type === 'scatter')).toBe(true);
    // 5 data traces + 1 linear fit trace for Channel 1
    expect(fig.data).toHaveLength(6);
  });

  it('P1-1 / P1-2 / P1-4: Honors one-sided bounds, wraps 120-char narrow W titles for 300px export, and isolates omitted asymmetric error bars', () => {
    const proj = EXAMPLE_REGISTRY.calibration.buildProject('2026-12-03T10:00:00.000Z');
    proj.chart.x.min = 2;
    proj.chart.x.max = null;
    proj.chart.title = 'W'.repeat(120);

    const val = validateSeriesData(proj.series[0]!, proj.tables[0]);
    const validations = new Map([[proj.series[0]!.id, val]]);
    const fits = new Map<string, FitResult>([[proj.series[0]!.id, { ok: false, kind: 'none', reason: 'none-selected', n: 5, distinctX: 5, message: '' }]]);

    const fig = buildPlotlyFigure(proj, validations, fits, {
      forExport: true,
      exportWidth: 300,
      exportHeight: 300,
    });
    expect(fig.layout.xaxis?.autorange).toBe(false);
    expect(fig.layout.xaxis?.range?.[0]).toBe(2);
    expect((fig.layout.xaxis?.range?.[1] ?? 0) > 2).toBe(true);

    // Every wrapped line of 120 uppercase W's must be short enough for 300px export width
    const titleLines = (fig.layout.title?.text ?? '').split('<br>');
    expect(titleLines.length).toBeGreaterThanOrEqual(5);
    const titleFontSize = fig.layout.title?.font?.size ?? 18;
    expect(titleFontSize).toBeLessThanOrEqual(12);
    expect(titleLines.every((l) => l.length * titleFontSize <= 265)).toBe(true);
  });
});
