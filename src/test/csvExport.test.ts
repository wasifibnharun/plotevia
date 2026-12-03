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

  it('P1-3: Preserves original input row numbers across metadata & sort, and keeps valid negative X numeric on excluded rows', () => {
    const proj = EXAMPLE_REGISTRY.spring.buildProject('2026-12-03T10:00:00.000Z');
    proj.tables[0] = {
      id: 'tbl-prov',
      name: 'meta.csv',
      headers: ['X', 'Y'],
      // Original file had row 1 metadata, row 2 headers -> data started on input rows 3, 4, 5, 6
      // Simulated sorted order after Sort by X: input rows [5, 3, 6, 4]
      rows: [
        ['-2', 'bad'], // Valid numeric X (-2) with excluded Y ('bad') -> X must stay unprefixed -2
        ['1', '2'],
        ['=1+1', '9'], // Invalid formula X -> must be neutralized with leading apostrophe
        ['10', '20'],
      ],
      rowNumbers: [5, 3, 6, 4],
      source: {
        kind: 'csv',
        fileName: 'meta.csv',
        sheetName: null,
        headerRowIndex: 1,
        decimalSeparator: '.',
        encoding: 'utf-8',
      },
    };
    proj.series[0]!.tableId = 'tbl-prov';

    const validations = new Map(
      proj.series.map((s) => [s.id, validateSeriesData(s, proj.tables.find((t) => t.id === s.tableId))]),
    );
    const csv = exportLongFormatCsv(proj, validations, true);
    const lines = csv.replace(/^\uFEFF/, '').trim().split('\r\n');

    // Original source rows preserved AND -2 excluded X stays numeric while '=1+1 stays neutralized
    expect(lines[1]).toContain(',5,-2,bad,,,excluded,Y: non-numeric');
    expect(lines[2]).toContain(',3,1,2,,,used,');
    expect(lines[3]).toContain(",6,'=1+1,9,,,excluded,X: non-numeric");
    expect(lines[4]).toContain(',4,10,20,,,used,');
  });
});
