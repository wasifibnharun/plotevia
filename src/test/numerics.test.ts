import { describe, expect, it } from 'vitest';
import {
  fitLinearOLS,
  fitQuadraticOLS,
  formatCenteredQuadraticEquation,
  formatCoefficientUnit,
  formatFitEquation,
  formatSignificant,
  sampleFitCurve,
} from '../domain/numerics';
import { validateSeriesData, type ValidPoint } from '../domain/validation';
import type { DataTable, SeriesConfig } from '../domain/project';

function makePoints(xs: number[], ys: number[]): ValidPoint[] {
  return xs.map((x, i) => ({
    sourceRow: i,
    inputRowNumber: i + 1,
    x,
    y: ys[i]!,
    xRaw: String(x),
    yRaw: String(ys[i]!),
    yErrPlus: null,
    yErrMinus: null,
  }));
}

describe('QA §A Mathematical Golden Tests (1–15)', () => {
  it('A1. Linear exact: x=[0..4], y=[1,3,5,7,9] -> m=2, b=1, R2=1', () => {
    const res = fitLinearOLS(makePoints([0, 1, 2, 3, 4], [1, 3, 5, 7, 9]));
    expect(res.ok).toBe(true);
    if (!res.ok || res.kind !== 'linear') return;
    expect(Math.abs(res.slope - 2) / 2).toBeLessThanOrEqual(1e-10);
    expect(Math.abs(res.intercept - 1) / 1).toBeLessThanOrEqual(1e-10);
    expect(res.r2).not.toBeNull();
    expect(Math.abs(res.r2! - 1)).toBeLessThanOrEqual(1e-12);
  });

  it('A2. Quadratic exact: x=[-2..2], y=[3,2,3,6,11] -> a=1, b=2, c=3, R2=1', () => {
    const res = fitQuadraticOLS(makePoints([-2, -1, 0, 1, 2], [3, 2, 3, 6, 11]));
    expect(res.ok).toBe(true);
    if (!res.ok || res.kind !== 'quadratic') return;
    expect(Math.abs(res.a! - 1) / 1).toBeLessThanOrEqual(1e-10);
    expect(Math.abs(res.b! - 2) / 2).toBeLessThanOrEqual(1e-10);
    expect(Math.abs(res.c! - 3) / 3).toBeLessThanOrEqual(1e-10);
    expect(Math.abs(res.r2! - 1)).toBeLessThanOrEqual(1e-12);
  });

  it('A3. Constant Y: y=[7,7,7] and y=[0.1,0.1,0.1] -> R2 undefined with message', () => {
    for (const yConst of [7, 0.1]) {
      const res = fitLinearOLS(makePoints([0, 1, 2], [yConst, yConst, yConst]));
      expect(res.ok).toBe(true);
      if (!res.ok || res.kind !== 'linear') return;
      expect(Math.abs(res.slope)).toBeLessThanOrEqual(1e-15 * Math.abs(res.yMean));
      expect(Math.abs(res.intercept - yConst) / yConst).toBeLessThanOrEqual(1e-10);
      expect(res.r2).toBeNull();
      expect(res.r2Reason).toContain('R² undefined');
      expect(res.warnings.some((w) => w.code === 'constant-y')).toBe(true);
    }
  });

  it('A4. All X identical: x=[2,2,2], y=[1,2,3] -> linear and quadratic refused', () => {
    const pts = makePoints([2, 2, 2], [1, 2, 3]);
    const lin = fitLinearOLS(pts);
    const quad = fitQuadraticOLS(pts);
    expect(lin.ok).toBe(false);
    expect(quad.ok).toBe(false);
    if (!lin.ok) expect(lin.message).toMatch(/identical|distinct/i);
    if (!quad.ok) expect(quad.message).toMatch(/identical|distinct/i);
  });

  it('A5. Too few points / distinct X -> refused', () => {
    const lin1 = fitLinearOLS(makePoints([1], [2]));
    expect(lin1.ok).toBe(false);
    const quad2 = fitQuadraticOLS(makePoints([0, 0, 1, 1], [1, 1.1, 2, 2.1]));
    expect(quad2.ok).toBe(false);
  });

  it('A6. Replicates allowed: x=[0,0,1,1,2,2], y=[0.9,1.1,2.9,3.1,4.9,5.1]', () => {
    const res = fitLinearOLS(makePoints([0, 0, 1, 1, 2, 2], [0.9, 1.1, 2.9, 3.1, 4.9, 5.1]));
    expect(res.ok).toBe(true);
    if (!res.ok || res.kind !== 'linear') return;
    expect(Math.abs(res.slope - 2) / 2).toBeLessThanOrEqual(1e-10);
    expect(Math.abs(res.intercept - 1) / 1).toBeLessThanOrEqual(1e-10);
    const expectedR2 = 1 - 0.06 / 16.06;
    expect(Math.abs(res.r2! - expectedR2)).toBeLessThanOrEqual(1e-12);
    expect(res.warnings).toHaveLength(0);
  });

  it('A7. Large offset linear: x=1e9+[0..4], y=2x+1 and x=1e6+0.1*[0..4]', () => {
    {
      const xs = [0, 1, 2, 3, 4].map((d) => 1e9 + d);
      const ys = xs.map((x) => 2 * x + 1);
      const res = fitLinearOLS(makePoints(xs, ys));
      expect(res.ok).toBe(true);
      if (!res.ok || res.kind !== 'linear') return;
      expect(Math.abs(res.slope - 2) / 2).toBeLessThanOrEqual(1e-9);
      expect(Math.abs(res.intercept - 1)).toBeLessThanOrEqual(
        1e-12 * (Math.abs(res.yMean) + Math.abs(res.slope * res.xMean)),
      );
      for (let i = 0; i < xs.length; i++) {
        const pred = res.predict(xs[i]!);
        expect(Math.abs(pred - ys[i]!) / Math.abs(ys[i]!)).toBeLessThanOrEqual(1e-12);
      }
    }
    {
      const xs = [0, 1, 2, 3, 4].map((d) => 1e6 + 0.1 * d);
      const ys = xs.map((x) => 2 * x + 1);
      const res = fitLinearOLS(makePoints(xs, ys));
      expect(res.ok).toBe(true);
      if (!res.ok || res.kind !== 'linear') return;
      expect(Math.abs(res.slope - 2) / 2).toBeLessThanOrEqual(1e-9);
      expect(Math.abs(res.intercept - 1)).toBeLessThanOrEqual(
        1e-12 * (Math.abs(res.yMean) + Math.abs(res.slope * res.xMean)),
      );
      for (let i = 0; i < xs.length; i++) {
        const pred = res.predict(xs[i]!);
        expect(Math.abs(pred - ys[i]!) / Math.abs(ys[i]!)).toBeLessThanOrEqual(1e-12);
      }
    }
  });

  it('A8. Large offset quadratic: x=1e5+[-2..2], y=(x-1e5)^2+2(x-1e5)+3', () => {
    const xs = [-2, -1, 0, 1, 2].map((d) => 1e5 + d);
    const ys = xs.map((x) => {
      const dx = x - 1e5;
      return dx * dx + 2 * dx + 3;
    });
    const res = fitQuadraticOLS(makePoints(xs, ys));
    expect(res.ok).toBe(true);
    if (!res.ok || res.kind !== 'quadratic') return;
    for (let i = 0; i < xs.length; i++) {
      const pred = res.predict(xs[i]!);
      expect(Math.abs(pred - ys[i]!) / Math.abs(ys[i]!)).toBeLessThanOrEqual(1e-9);
    }
    expect(Math.abs(res.alpha - 1) / 1).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(res.beta - 2) / 2).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(res.gamma - 3) / 3).toBeLessThanOrEqual(1e-9);
    expect(res.warnings.some((w) => w.code === 'raw-coefficient-sensitivity')).toBe(true);
    expect(formatCenteredQuadraticEquation(res, 6)).toContain('100000');
  });

  it('A9. Conditioning: x=[0,1,1+1e-12,1+2e-12] refused; x=[0,1,1+1e-7,1+2e-7] warning', () => {
    const severe = fitQuadraticOLS(makePoints([0, 1, 1 + 1e-12, 1 + 2e-12], [1, 2, 2.0001, 2.0002]));
    expect(severe.ok).toBe(false);
    if (!severe.ok) {
      expect(severe.reason).toBe('ill-conditioned');
      expect(severe.message).toContain('ill-conditioned');
    }

    const mild = fitQuadraticOLS(makePoints([0, 1, 1 + 1e-7, 1 + 2e-7], [0, 1, 1 + 1e-7, 1 + 2e-7]));
    expect(mild.ok).toBe(true);
    if (mild.ok && mild.kind === 'quadratic') {
      expect(mild.warnings.some((w) => w.code === 'ill-conditioned-warn')).toBe(true);
    }
  });

  it('A10. Mixed validity: Y=["1","","abc","3","NaN","0","-2e-3"] -> keeps rows 0,3,5,6', () => {
    const table: DataTable = {
      id: 't1',
      name: 'mixed',
      headers: ['X', 'Y'],
      rows: [
        ['0', '1'],
        ['1', ''],
        ['2', 'abc'],
        ['3', '3'],
        ['4', 'NaN'],
        ['5', '0'],
        ['6', '-2e-3'],
      ],
      source: {
        kind: 'csv',
        fileName: 'mixed.csv',
        sheetName: null,
        headerRowIndex: 0,
        decimalSeparator: '.',
        encoding: 'utf-8',
      },
    };
    const series: SeriesConfig = {
      id: 's1',
      name: 'Mixed',
      tableId: 't1',
      xColumn: 0,
      yColumn: 1,
      errorBars: { mode: 'none' },
      visible: true,
      style: {
        color: '#1D4ED8',
        marker: 'circle',
        markerSize: 8,
        showMarkers: true,
        showLine: false,
        lineWidth: 2,
      },
      fit: { kind: 'linear', visible: true, showEquationOnChart: false },
    };
    const val = validateSeriesData(series, table);
    expect(val.points.map((p) => p.sourceRow)).toEqual([0, 3, 5, 6]);
    expect(val.points.find((p) => p.sourceRow === 5)?.y).toBe(0);
    expect(val.points.find((p) => p.sourceRow === 6)?.y).toBe(-0.002);
    expect(val.reasonCounts.empty).toBe(1);
    expect(val.reasonCounts['non-numeric']).toBe(1);
    expect(val.reasonCounts['non-finite']).toBe(1);
  });

  it('A11. Overflow: x=[1e200,2e200,3e200], y=2x -> m=2 without Infinity/NaN', () => {
    const xs = [1e200, 2e200, 3e200];
    const ys = [2e200, 4e200, 6e200];
    const res = fitLinearOLS(makePoints(xs, ys));
    expect(res.ok).toBe(true);
    if (!res.ok || res.kind !== 'linear') return;
    expect(Number.isFinite(res.slope)).toBe(true);
    expect(Math.abs(res.slope - 2) / 2).toBeLessThanOrEqual(1e-12);
    expect(Number.isFinite(res.intercept)).toBe(true);
  });

  it('A12. Tiny scale: x=[0..4], y=1e-20*(2x+1) -> m=2e-20, b=1e-20, R2=1', () => {
    const xs = [0, 1, 2, 3, 4];
    const ys = xs.map((x) => 1e-20 * (2 * x + 1));
    const res = fitLinearOLS(makePoints(xs, ys));
    expect(res.ok).toBe(true);
    if (!res.ok || res.kind !== 'linear') return;
    expect(Math.abs(res.slope - 2e-20) / 2e-20).toBeLessThanOrEqual(1e-10);
    expect(Math.abs(res.intercept - 1e-20) / 1e-20).toBeLessThanOrEqual(1e-10);
    expect(res.r2).not.toBeNull();
    expect(Math.abs(res.r2! - 1)).toBeLessThanOrEqual(1e-12);
  });

  it('A13. n = p: linear (2 pts) & quadratic (3 pts) -> R2=1 plus warning', () => {
    const lin = fitLinearOLS(makePoints([0, 1], [1, 3]));
    expect(lin.ok).toBe(true);
    if (lin.ok && lin.kind === 'linear') {
      expect(lin.r2).toBe(1);
      expect(lin.warnings.some((w) => w.code === 'n-equals-p')).toBe(true);
    }
    const quad = fitQuadraticOLS(makePoints([-1, 0, 1], [2, 3, 6]));
    expect(quad.ok).toBe(true);
    if (quad.ok && quad.kind === 'quadratic') {
      expect(quad.r2).toBe(1);
      expect(quad.warnings.some((w) => w.code === 'n-equals-p')).toBe(true);
    }
  });

  it('A14. SAMPLE_NOISY.csv linear fit -> exact golden values + S1 standard errors', () => {
    const xs = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0];
    const ys = [1.07, 2.01, 2.93, 4.04, 4.97, 6.08];
    const res = fitLinearOLS(makePoints(xs, ys));
    expect(res.ok).toBe(true);
    if (!res.ok || res.kind !== 'linear') return;
    expect(Math.abs(res.slope - 2.00228571428571) / 2.00228571428571).toBeLessThanOrEqual(1e-10);
    expect(Math.abs(res.intercept - 0.0126666666666667) / 0.0126666666666667).toBeLessThanOrEqual(
      1e-10,
    );
    expect(Math.abs(res.r2! - 0.999025440209081)).toBeLessThanOrEqual(1e-12);
    expect(Math.abs(res.seSlope! - 0.0312688582554) / 0.0312688582554).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(res.seIntercept! - 0.0608873537056) / 0.0608873537056).toBeLessThanOrEqual(
      1e-9,
    );
  });

  it('A15. Error bars: negative/blank/text omit bar only; point stays fitted', () => {
    const table: DataTable = {
      id: 't-err',
      name: 'errors',
      headers: ['X', 'Y', 'Err'],
      rows: [
        ['0', '1', '0.1'],
        ['1', '3', '-0.2'],
        ['2', '5', ''],
        ['3', '7', 'bad'],
        ['4', '9', '0.2'],
      ],
      source: {
        kind: 'csv',
        fileName: 'err.csv',
        sheetName: null,
        headerRowIndex: 0,
        decimalSeparator: '.',
        encoding: 'utf-8',
      },
    };
    const series: SeriesConfig = {
      id: 's-err',
      name: 'Err',
      tableId: 't-err',
      xColumn: 0,
      yColumn: 1,
      errorBars: { mode: 'symmetric', column: 2 },
      visible: true,
      style: {
        color: '#1D4ED8',
        marker: 'circle',
        markerSize: 8,
        showMarkers: true,
        showLine: false,
        lineWidth: 2,
      },
      fit: { kind: 'linear', visible: true, showEquationOnChart: false },
    };
    const val = validateSeriesData(series, table);
    expect(val.points).toHaveLength(5);
    expect(val.omittedErrorBarCount).toBe(3);
    expect(val.points[1]!.yErrPlus).toBeNull();
    expect(val.points[0]!.yErrPlus).toBe(0.1);
    const fit = fitLinearOLS(val.points);
    expect(fit.ok).toBe(true);
    if (fit.ok && fit.kind === 'linear') {
      expect(fit.slope).toBeCloseTo(2, 10);
      expect(fit.intercept).toBeCloseTo(1, 10);
    }
  });

  it('Formats units, significant figures, equations, and samples fit curves on log axes', () => {
    expect(formatCoefficientUnit('slope', 'g', 'mV')).toBe('mV/g');
    expect(formatCoefficientUnit('quad-a', 'm', 'N')).toBe('N/m²');
    expect(formatCoefficientUnit('slope', 'm·s', 'N')).toBe('N/(m·s)');
    expect(formatSignificant(-0, 6)).toBe('0');
    expect(formatSignificant(1e-6, 4)).toBe('1e-6');

    const lin = fitLinearOLS(makePoints([1, 2, 10], [2, 4, 20]));
    expect(lin.ok).toBe(true);
    if (lin.ok && lin.kind === 'linear') {
      expect(formatFitEquation(lin, 6)).toBe('y = 2x');
      const sampled = sampleFitCurve(lin, 'log', 'log', 16);
      expect(sampled.xs).toHaveLength(16);
      expect(sampled.xs[0]).toBeCloseTo(1, 10);
      expect(sampled.xs[15]).toBeCloseTo(10, 10);
    }
  });

  it('P0-1: Handles extreme 1e155 quadratic X scaling, flags slope underflow, samples +-1e308 bounds, and computes nonzero SEs on near-constant Y', () => {
    // 1. Quadratic X = [-2e155, -1e155, 0, 1e155, 2e155], Y = [4e10, 1e10, 0, 1e10, 4e10] -> a = 1e-300
    const quadExtreme = fitQuadraticOLS(
      makePoints([-2e155, -1e155, 0, 1e155, 2e155], [4e10, 1e10, 0, 1e10, 4e10]),
    );
    expect(quadExtreme.ok).toBe(true);
    if (quadExtreme.ok && quadExtreme.kind === 'quadratic') {
      expect(quadExtreme.a).not.toBeNull();
      expect(Math.abs(quadExtreme.a! - 1e-300) / 1e-300).toBeLessThanOrEqual(1e-9);
      expect(Math.abs(quadExtreme.alpha - 1e-300) / 1e-300).toBeLessThanOrEqual(1e-9);
      expect(Math.abs(quadExtreme.r2! - 1)).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(quadExtreme.predict(2e155) - 4e10) / 4e10).toBeLessThanOrEqual(1e-9);
    }

    // 2. Linear slope underflow: true slope ~1e-350 < MIN_VALUE -> explicit numeric-range diagnosis (not slope 0)
    const linUnderflow = fitLinearOLS(makePoints([0, 1e100, 2e100], [0, 1e-250, 2e-250]));
    expect(linUnderflow.ok).toBe(false);
    if (!linUnderflow.ok) {
      expect(linUnderflow.reason).toBe('numeric-range');
      expect(linUnderflow.message).toMatch(/range|underflow|double/i);
    }

    // 3. Quadratic curvature underflow: X = [-2e170..2e170], Y = [4e10, 1e10, 0, 1e10, 4e10] -> true a = 1e-330
    const quadUnderflow = fitQuadraticOLS(
      makePoints([-2e170, -1e170, 0, 1e170, 2e170], [4e10, 1e10, 0, 1e10, 4e10]),
    );
    expect(quadUnderflow.ok).toBe(false);
    if (!quadUnderflow.ok) {
      expect(quadUnderflow.reason).toBe('numeric-range');
    }

    // 4. Curve sampling across [-1e308, 0, 1e308] without maxX - minX overflow
    const extremeLin = fitLinearOLS(makePoints([-1e308, 0, 1e308], [-1, 0, 1]));
    expect(extremeLin.ok).toBe(true);
    if (extremeLin.ok && extremeLin.kind === 'linear') {
      const sampled = sampleFitCurve(extremeLin, 'linear', 'linear', 64);
      expect(sampled.xs).toHaveLength(64);
      expect(sampled.ys).toHaveLength(64);
      expect(sampled.xs.every(Number.isFinite)).toBe(true);
      expect(sampled.ys.every(Number.isFinite)).toBe(true);
    }

    // 5. Near-constant Y with nonzero residuals -> r2 undefined, but SEs remain > 0
    const nearConst = fitLinearOLS(
      makePoints([0, 1, 2, 3], [1e14, 1e14 + 0.5, 1e14 - 0.5, 1e14 + 0.25]),
    );
    expect(nearConst.ok).toBe(true);
    if (nearConst.ok && nearConst.kind === 'linear') {
      expect(nearConst.r2).toBeNull();
      expect(nearConst.warnings.some((w) => w.code === 'constant-y')).toBe(true);
      expect(nearConst.seSlope).not.toBeNull();
      expect(nearConst.seSlope!).toBeGreaterThan(0);
      expect(nearConst.seIntercept).not.toBeNull();
      expect(nearConst.seIntercept!).toBeGreaterThan(0);
    }
  });
});
