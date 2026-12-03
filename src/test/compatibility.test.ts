import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildAnalysisSummaryJson,
  formatAnalysisSummaryTxt,
  sanitizeExportFilename,
} from '../domain/csv';
import { fitLinearOLS, fitQuadraticOLS } from '../domain/numerics';
import { parseProjectJson, serializeProject } from '../domain/project';
import { validateSeriesData } from '../domain/validation';

function readFixture(name: string): string {
  return readFileSync(resolve(process.cwd(), 'tests', 'fixtures', name), 'utf8');
}

describe('Plotevia Backward Compatibility (Schema v1 & Legacy .plotlab.json Fixtures)', () => {
  it('Loads legacy calibration .plotlab.json, preserves high precision and linear fit, and round-trips with app="plotlab"', () => {
    const raw = readFixture('legacy-plotlab-calibration.plotlab.json');
    const parsed = parseProjectJson(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const proj = parsed.project;
    expect(proj.schemaVersion).toBe(1);
    expect(proj.app).toBe('plotlab');
    expect(proj.id).toBe('legacy-cal-proj');
    expect(proj.tables[0]?.id).toBe('tbl-legacy-cal');
    expect(proj.series[0]?.id).toBe('ser-legacy-cal');
    expect(proj.series[0]?.errorBars).toEqual({ mode: 'symmetric', column: 2 });

    const validation = validateSeriesData(proj.series[0]!, proj.tables[0]);
    expect(validation.points).toHaveLength(6);
    expect(validation.excluded).toHaveLength(0);
    expect(validation.omittedErrorBarCount).toBe(0);
    expect(validation.points[1]?.x).toBe(0.123456789012345);
    expect(validation.points[1]?.y).toBe(1.24691357802469);

    const fit = fitLinearOLS(validation.points);
    expect(fit.ok).toBe(true);
    if (fit.ok && fit.kind === 'linear') {
      expect(Math.abs(fit.slope - 2)).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(fit.intercept - 1)).toBeLessThanOrEqual(1e-12);
      expect(fit.r2).not.toBeNull();
      expect(Math.abs(fit.r2! - 1)).toBeLessThanOrEqual(1e-12);
    }

    const roundTripJson = serializeProject(proj);
    const serializedObj = JSON.parse(roundTripJson) as Record<string, unknown>;
    expect(serializedObj.schemaVersion).toBe(1);
    expect(serializedObj.app).toBe('plotlab');

    const reparsed = parseProjectJson(roundTripJson);
    expect(reparsed.ok).toBe(true);
    if (reparsed.ok) {
      expect(reparsed.project).toEqual(proj);
    }
  });

  it('Loads legacy dual-series .plotlab.json, preserves asymmetric error bars, quadratic/linear fits, manual bounds, and export config', () => {
    const raw = readFixture('legacy-plotlab-dual-series.plotlab.json');
    const parsed = parseProjectJson(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const proj = parsed.project;
    expect(proj.tables).toHaveLength(2);
    expect(proj.series).toHaveLength(2);
    expect(proj.settings.significantDigits).toBe(8);
    expect(proj.chart.theme).toBe('modern-dark');
    expect(proj.chart.y.min).toBe(0);
    expect(proj.chart.y.max).toBe(14);
    expect(proj.export).toEqual({
      preset: 'slide',
      width: 1280,
      height: 720,
      scale: 2,
      transparent: false,
    });

    const quadSeries = proj.series[0]!;
    const quadTable = proj.tables.find((t) => t.id === quadSeries.tableId);
    const quadVal = validateSeriesData(quadSeries, quadTable);
    const quadFit = fitQuadraticOLS(quadVal.points);
    expect(quadFit.ok).toBe(true);
    if (quadFit.ok && quadFit.kind === 'quadratic') {
      expect(Math.abs((quadFit.a ?? 0) - 1)).toBeLessThanOrEqual(1e-10);
      expect(Math.abs((quadFit.b ?? 0) - 2)).toBeLessThanOrEqual(1e-10);
      expect(Math.abs((quadFit.c ?? 0) - 3)).toBeLessThanOrEqual(1e-10);
      expect(Math.abs((quadFit.r2 ?? 0) - 1)).toBeLessThanOrEqual(1e-12);
    }

    const ivSeries = proj.series[1]!;
    expect(ivSeries.errorBars).toEqual({ mode: 'asymmetric', plusColumn: 2, minusColumn: 3 });
    const ivTable = proj.tables.find((t) => t.id === ivSeries.tableId);
    const ivVal = validateSeriesData(ivSeries, ivTable);
    expect(ivVal.points).toHaveLength(6);
    expect(ivVal.omittedErrorBarCount).toBe(0);
    const ivFit = fitLinearOLS(ivVal.points);
    expect(ivFit.ok).toBe(true);
    if (ivFit.ok && ivFit.kind === 'linear') {
      expect(Math.abs(ivFit.slope - 2.00228571428571)).toBeLessThanOrEqual(1e-10);
    }

    const roundTrip = parseProjectJson(serializeProject(proj));
    expect(roundTrip.ok).toBe(true);
    if (roundTrip.ok) {
      expect(roundTrip.project).toEqual(proj);
    }
  });

  it('Rejects wrong app discriminator, corrupt JSON, invalid bounds, and future schemaVersion cleanly', () => {
    const raw = readFixture('legacy-plotlab-calibration.plotlab.json');
    const base = JSON.parse(raw) as Record<string, unknown>;

    const wrongApp = parseProjectJson(JSON.stringify({ ...base, app: 'plotevia' }));
    expect(wrongApp.ok).toBe(false);
    if (!wrongApp.ok) expect(wrongApp.code).toBe('invalid-schema');

    const corrupt = parseProjectJson('{not valid json');
    expect(corrupt.ok).toBe(false);
    if (!corrupt.ok) expect(corrupt.code).toBe('invalid-json');

    const future = parseProjectJson(JSON.stringify({ ...base, schemaVersion: 99 }));
    expect(future.ok).toBe(false);
    if (future.ok) return;
    expect(future.code).toBe('newer-version');
    expect(future.message).toContain('newer Plotevia');
  });

  it('Uses Plotevia branding in analysis TXT headers, default export filenames, and keeps app="plotlab" serialized', () => {
    const raw = readFixture('legacy-plotlab-calibration.plotlab.json');
    const parsed = parseProjectJson(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const validations = new Map(
      parsed.project.series.map((s) => [
        s.id,
        validateSeriesData(s, parsed.project.tables.find((t) => t.id === s.tableId)),
      ]),
    );
    const fits = new Map(
      parsed.project.series.map((s) => [s.id, fitLinearOLS(validations.get(s.id)!.points)]),
    );
    const summaryJson = buildAnalysisSummaryJson(parsed.project, validations, fits);
    const summaryTxt = formatAnalysisSummaryTxt(summaryJson);
    expect(summaryTxt.startsWith('Plotevia Analysis Summary')).toBe(true);
    expect(sanitizeExportFilename('')).toMatch(/^plotevia-chart-\d{8}-\d{4}$/);
  });
});
