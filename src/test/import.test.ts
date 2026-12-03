import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectDefaultHeaderRow, disambiguateHeaders } from '../domain/parsing';
import { validateSeriesData } from '../domain/validation';
import { parseCsvTextSync, parsePastedText } from '../features/import/importService';
import type { DataTable, SeriesConfig } from '../domain/project';

describe('Import Service & Journey B Fixture Tests', () => {
  it('Parses Journey B fixture CSV with exactly 6 valid and 3 excluded rows', () => {
    const rawCsv = readFileSync(join(process.cwd(), 'tests', 'fixtures', 'journey-b.csv'), 'utf8');
    const parsed = parseCsvTextSync(rawCsv);
    expect(parsed.delimiter).toBe(',');
    // Trim trailing empty newline row from PapaParse
    const nonTrailing = parsed.rows.filter((r, i) => !(i === parsed.rows.length - 1 && r.every((c) => c === null)));
    const headerIdx = detectDefaultHeaderRow(nonTrailing, '.');
    expect(headerIdx).toBe(0);

    const headers = disambiguateHeaders((nonTrailing[0] ?? []).map((c) => (c === null ? '' : String(c))));
    const dataRows = nonTrailing.slice(1);

    const table: DataTable = {
      id: 't-jb',
      name: 'journey-b.csv',
      headers,
      rows: dataRows,
      source: {
        kind: 'csv',
        fileName: 'journey-b.csv',
        sheetName: null,
        headerRowIndex: 0,
        decimalSeparator: '.',
        encoding: 'utf-8',
      },
    };
    const series: SeriesConfig = {
      id: 's-jb',
      name: 'Extension',
      tableId: 't-jb',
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
      fit: { kind: 'linear', visible: true, showEquationOnChart: true },
    };

    const val = validateSeriesData(series, table);
    expect(val.points).toHaveLength(6);
    expect(val.points[0]!.x).toBe(0);
    expect(val.points[0]!.y).toBe(0);
    expect(val.excluded).toHaveLength(3);
    expect(val.excluded.map((e) => `${e.origin}:${e.reason}`)).toEqual([
      'Y:empty',
      'Y:non-numeric',
      'X:empty',
    ]);
  });

  it('Handles semicolon CSV, tab paste, quoted delimiters/newlines, and rejects oversized paste', async () => {
    const semi = parseCsvTextSync('A;B\n"1;2";3,5\n4;5,5');
    expect(semi.delimiter).toBe(';');

    const quoted = parseCsvTextSync('X,Note\n1,"hello, ""world""\nline2"');
    expect(quoted.rows[1]![1]).toContain('hello, "world"\nline2');

    const paste = await parsePastedText('Voltage\tCurrent\n0.5\t1.07\n1.0\t2.01');
    expect(paste.delimiter).toBe('\t');
    expect(paste.sheets[0]!.rows).toHaveLength(3);

    const hugePaste = '1\t2\n'.repeat(1_500_000);
    await expect(parsePastedText(hugePaste)).rejects.toThrow(/5 MB/);
  });

  it('P0-2: Clamps and disambiguates 201+ char headers to <= 200 chars uniquely', () => {
    const longA = 'H'.repeat(205);
    const longB = 'H'.repeat(205);
    const hdrs = disambiguateHeaders([longA, longB, 'X']);
    expect(hdrs).toHaveLength(3);
    expect(new Set(hdrs).size).toBe(3);
    expect(hdrs.every((h) => h.length <= 200)).toBe(true);
  });
});
