import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectDefaultHeaderRow, disambiguateHeaders } from '../domain/parsing';
import { validateSeriesData } from '../domain/validation';
import { parseCsvTextSync, parseImportedFile, parsePastedText } from '../features/import/importService';
import { inspectAndReadXlsxSheet } from '../features/import/xlsxSafe';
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

  it('P1-3 & P1-5: Rejects unterminated quotes, preserves XLSX #DIV/0! diagnostics & lazy sheet load, blocks ZIP bombs, and handles pre-aborted signals cleanly', async () => {
    // 1. Unterminated quoted CSV must throw cleanly
    expect(() => parseCsvTextSync('a,b\n1,2\n3,"unterminated\n4,5')).toThrow(/Malformed CSV quotes/i);

    // 2. Genuine 2-sheet XLSX preserves full float precision, Date, Boolean, AND #DIV/0! error cell
    const xlsxBytes = readFileSync(join(process.cwd(), 'tests', 'fixtures', 'scientific-workbook.xlsx'));
    const ab = xlsxBytes.buffer.slice(xlsxBytes.byteOffset, xlsxBytes.byteOffset + xlsxBytes.byteLength);

    const sheet0 = await inspectAndReadXlsxSheet(ab, 0);
    expect(sheet0.sheetNames).toEqual(['Measurements', 'Calibration']);
    expect(sheet0.sheetName).toBe('Measurements');
    expect(sheet0.rows[1]![1]).toBe(1.2345678901234567);

    const tbl: DataTable = {
      id: 't-xlsx',
      name: 'scientific-workbook.xlsx (Measurements)',
      headers: ['X', 'Y'],
      rows: sheet0.rows.slice(1),
      source: {
        kind: 'xlsx',
        fileName: 'scientific-workbook.xlsx',
        sheetName: 'Measurements',
        headerRowIndex: 0,
        decimalSeparator: '.',
        encoding: null,
      },
    };
    const ser: SeriesConfig = {
      id: 's-xlsx',
      name: 'XLSX series',
      tableId: 't-xlsx',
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
      fit: { kind: 'none', visible: true, showEquationOnChart: false },
    };
    const val = validateSeriesData(ser, tbl);
    expect(val.points).toHaveLength(1);
    expect(val.points[0]!.y).toBe(1.2345678901234567);
    expect(val.excluded).toHaveLength(3);
    expect(val.excluded.map((e) => e.reason)).toEqual([
      'date-unsupported',
      'boolean',
      'non-finite', // #DIV/0! MUST NOT become 'empty'
    ]);

    // Lazy load Sheet 2
    const sheet1 = await inspectAndReadXlsxSheet(ab, 1);
    expect(sheet1.sheetName).toBe('Calibration');
    expect(sheet1.rows).toEqual([
      ['X', 'Y'],
      [0, 1],
      [1, 3],
      [2, 5],
    ]);

    // 3. Synthetic zip bomb: forge Central Directory uncompressedSize > 50 MiB
    const bomb = new Uint8Array(xlsxBytes);
    for (let i = 0; i < bomb.length - 28; i++) {
      // Find CD header PK\x01\x02
      if (bomb[i] === 0x50 && bomb[i + 1] === 0x4b && bomb[i + 2] === 0x01 && bomb[i + 3] === 0x02) {
        // uncompressedSize is at offset +24 (uint32LE): set to 60 MiB (0x03C00000)
        const view = new DataView(bomb.buffer);
        view.setUint32(i + 24, 60 * 1024 * 1024, true);
        break;
      }
    }
    await expect(inspectAndReadXlsxSheet(bomb.buffer, 0)).rejects.toThrow(/50 MB safety limit/i);

    // 4. Pre-aborted signal must reject cleanly without ReferenceError
    const controller = new AbortController();
    controller.abort();
    const dummyFile = new File(['x,y\n1,2'], 'abort.csv', { type: 'text/csv' });
    await expect(parseImportedFile(dummyFile, controller.signal)).rejects.toThrow('Import cancelled.');
  });
});
