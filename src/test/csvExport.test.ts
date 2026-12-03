import { describe, expect, it } from 'vitest';
import { exportLongFormatCsv, sanitizeCsvTextField } from '../domain/csv';
import { EXAMPLE_REGISTRY } from '../domain/examples';
import { validateSeriesData } from '../domain/validation';

describe('Safe CSV Export & Formula Injection Protection', () => {
  it('Neutralizes formula-prefixed text while preserving valid negative numbers', () => {
    expect(sanitizeCsvTextField('=cmd|calc')).toBe("'=cmd|calc");
    expect(sanitizeCsvTextField('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(sanitizeCsvTextField('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvTextField('@SUM(1,2)')).toBe("'@SUM(1,2)");
    expect(sanitizeCsvTextField('\t123')).toBe("'\t123");
    expect(sanitizeCsvTextField('Normal label')).toBe('Normal label');

    const proj = EXAMPLE_REGISTRY.spring.buildProject('2026-12-03T10:00:00.000Z');
    proj.series[0]!.name = '=MALICIOUS_SERIES';
    proj.tables[0]!.rows.push(['=1+1', '99']); // excluded non-numeric with leading '='

    const validations = new Map(
      proj.series.map((s) => [s.id, validateSeriesData(s, proj.tables.find((t) => t.id === s.tableId))]),
    );

    const csv = exportLongFormatCsv(proj, validations, true);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).toContain("'=MALICIOUS_SERIES");
    // Negative numeric X values (-2, -1) MUST NOT have a leading apostrophe
    expect(csv).toContain(',-2,3,');
    expect(csv).toContain(',-1,2,');
    // Excluded formula text cell MUST be neutralized
    expect(csv).toContain("'=1+1,99");
  });

  it('Round-trips numeric precision via Number(exported) === original', () => {
    const proj = EXAMPLE_REGISTRY['iv-noisy'].buildProject('2026-12-03T10:00:00.000Z');
    proj.tables[0]!.rows[0] = ['0.123456789012345', '-1.23456789012345e-7', '0.08'];
    const validations = new Map(
      proj.series.map((s) => [s.id, validateSeriesData(s, proj.tables.find((t) => t.id === s.tableId))]),
    );
    const csv = exportLongFormatCsv(proj, validations, true);
    const lines = csv.replace(/^\uFEFF/, '').trim().split('\r\n');
    const firstDataCols = lines[1]!.split(',');
    expect(Number(firstDataCols[2])).toBe(0.123456789012345);
    expect(Number(firstDataCols[3])).toBe(-1.23456789012345e-7);
  });
});
