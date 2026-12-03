import { describe, expect, it } from 'vitest';
import { computeDerived } from '../app/store';
import { EXAMPLE_REGISTRY } from '../domain/examples';
import { validateSeriesData } from '../domain/validation';
import { buildPlotlyFigure } from '../features/chart/plotlyAdapter';

describe('Release Hardening Unit Regression Tests (P1-1, P1-4)', () => {
  it('P1-1: computeDerived enforces 50,000-point limit BEFORE running OLS fitting', () => {
    const base = EXAMPLE_REGISTRY.calibration.buildProject('2026-12-03T10:00:00.000Z');
    base.series[0]!.fit.kind = 'linear';
    base.tables[0]!.rows = Array.from({ length: 50_001 }, (_, i) => [String(i), String(2 * i + 1), '0.1']);

    const derived = computeDerived(base);
    expect(derived.pointLimit.totalUsedPoints).toBe(50_001);
    expect(derived.pointLimit.exceedsLimit).toBe(true);

    const fit = derived.fits.get(base.series[0]!.id);
    expect(fit).toBeDefined();
    expect(fit?.ok).toBe(false);
    if (fit && !fit.ok) {
      expect(fit.reason).toBe('point-limit-exceeded');
    }
  });

  it('P1-4: Asymmetric error bars require valid non-negative plus AND minus; omitted points do not receive error_y bars', () => {
    const proj = EXAMPLE_REGISTRY.calibration.buildProject('2026-12-03T10:00:00.000Z');
    proj.tables[0]!.headers = ['X', 'Y', 'Err+', 'Err-'];
    proj.tables[0]!.rows = [
      ['1', '10', '1', null],
      ['2', '20', '1', '2'],
      ['3', '30', null, null],
      ['4', '40', '-1', '1'],
    ];
    proj.series[0]!.errorBars = { mode: 'asymmetric', plusColumn: 2, minusColumn: 3 };

    const val = validateSeriesData(proj.series[0]!, proj.tables[0]);
    expect(val.points).toHaveLength(4);
    expect(val.omittedErrorBarCount).toBe(3);

    // Only index 1 (X=2, Y=20) has both valid non-negative bounds
    expect(val.points[0]!.yErrPlus).toBeNull();
    expect(val.points[0]!.yErrMinus).toBeNull();
    expect(val.points[1]!.yErrPlus).toBe(1);
    expect(val.points[1]!.yErrMinus).toBe(2);
    expect(val.points[2]!.yErrPlus).toBeNull();
    expect(val.points[2]!.yErrMinus).toBeNull();
    expect(val.points[3]!.yErrPlus).toBeNull();
    expect(val.points[3]!.yErrMinus).toBeNull();

    const fig = buildPlotlyFigure(
      proj,
      new Map([[proj.series[0]!.id, val]]),
      new Map(),
    );
    // Main trace plots all 4 points with NO error_y; companion error trace has ONLY the 1 valid point
    expect(fig.data[0]?.x).toEqual([1, 2, 3, 4]);
    expect(fig.data[0]?.error_y).toBeUndefined();
    expect(fig.data[1]?.x).toEqual([2]);
    expect(fig.data[1]?.y).toEqual([20]);
    expect(fig.data[1]?.error_y?.array).toEqual([1]);
    expect(fig.data[1]?.error_y?.arrayminus).toEqual([2]);
    expect(fig.data[1]?.showlegend).toBe(false);
  });
});
