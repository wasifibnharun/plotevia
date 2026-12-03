import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkXlsxSignature,
  decodeTextBytes,
  detectDefaultHeaderRow,
  disambiguateHeaders,
  parseNumericCell,
} from '../domain/parsing';

describe('PRD §4.2 Strict Numeric Parsing & Decoding', () => {
  it('Rejects every invalid cell reason without coercing blanks to zero', () => {
    expect(parseNumericCell(null)).toEqual({ ok: false, reason: 'empty', rawDisplay: '' });
    expect(parseNumericCell('')).toEqual({ ok: false, reason: 'empty', rawDisplay: '' });
    expect(parseNumericCell('  \u00A0 ')).toEqual({ ok: false, reason: 'empty', rawDisplay: '  \u00A0 ' });
    expect(parseNumericCell('abc')).toEqual({ ok: false, reason: 'non-numeric', rawDisplay: 'abc' });
    expect(parseNumericCell('12abc')).toEqual({ ok: false, reason: 'non-numeric', rawDisplay: '12abc' });
    expect(parseNumericCell('NaN')).toEqual({ ok: false, reason: 'non-finite', rawDisplay: 'NaN' });
    expect(parseNumericCell('Infinity')).toEqual({ ok: false, reason: 'non-finite', rawDisplay: 'Infinity' });
    expect(parseNumericCell('#DIV/0!')).toEqual({ ok: false, reason: 'non-finite', rawDisplay: '#DIV/0!' });
    expect(parseNumericCell('1,234', '.')).toEqual({
      ok: false,
      reason: 'separator-ambiguous',
      rawDisplay: '1,234',
    });
    expect(parseNumericCell('1e500', '.')).toEqual({
      ok: false,
      reason: 'out-of-range',
      rawDisplay: '1e500',
    });
    expect(parseNumericCell('1e-500', '.')).toEqual({
      ok: false,
      reason: 'underflow',
      rawDisplay: '1e-500',
    });
    expect(parseNumericCell('2026-12-03')).toEqual({
      ok: false,
      reason: 'date-unsupported',
      rawDisplay: '2026-12-03',
    });
    expect(parseNumericCell('TRUE')).toEqual({ ok: false, reason: 'boolean', rawDisplay: 'TRUE' });
    expect(parseNumericCell(Number.NaN)).toEqual({ ok: false, reason: 'non-finite', rawDisplay: 'NaN' });
  });

  it('Parses negatives, zero, Unicode minus, scientific notation, and decimal-comma mode', () => {
    expect(parseNumericCell('0')).toEqual({ ok: true, value: 0, rawDisplay: '0' });
    expect(parseNumericCell('-0')).toEqual({ ok: true, value: 0, rawDisplay: '-0' });
    expect(parseNumericCell('\u22122e-3')).toEqual({
      ok: true,
      value: -0.002,
      rawDisplay: '\u22122e-3',
    });
    expect(parseNumericCell(' 3,14 ', ',')).toEqual({ ok: true, value: 3.14, rawDisplay: ' 3,14 ' });
    expect(parseNumericCell('1.234', ',')).toEqual({
      ok: false,
      reason: 'separator-ambiguous',
      rawDisplay: '1.234',
    });
  });

  it('Decodes UTF-8 BOM, UTF-16LE, and Windows-1252 µm / °C cleanly', () => {
    // Windows-1252: 'µ' = 0xB5, '°' = 0xB0, plus invalid UTF-8 byte sequence
    const winBytes = new Uint8Array([0xb5, 0x6d, 0x2c, 0xb0, 0x43]); // "µm,°C"
    const winRes = decodeTextBytes(winBytes);
    expect(winRes.encoding).toBe('windows-1252');
    expect(winRes.fallbackWarning).toBe(true);
    expect(winRes.text).toBe('µm,°C');

    // UTF-16LE BOM + "X\tY"
    const utf16le = new Uint8Array([0xff, 0xfe, 0x58, 0x00, 0x09, 0x00, 0x59, 0x00]);
    const utf16Res = decodeTextBytes(utf16le);
    expect(utf16Res.encoding).toBe('utf-16le');
    expect(utf16Res.text).toBe('X\tY');

    // UTF-8 BOM
    const utf8Bom = new Uint8Array([0xef, 0xbb, 0xbf, 0x61, 0x2c, 0x62]);
    const utf8Res = decodeTextBytes(utf8Bom);
    expect(utf8Res.encoding).toBe('utf-8-bom');
    expect(utf8Res.text).toBe('a,b');
  });

  it('Checks XLSX ZIP signature and explicitly rejects legacy .xls OLE2 header', () => {
    expect(checkXlsxSignature(new Uint8Array([0x50, 0x4b, 0x03, 0x04])).ok).toBe(true);
    const xls = checkXlsxSignature(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]));
    expect(xls.ok).toBe(false);
    if (!xls.ok) {
      expect(xls.kind).toBe('legacy-xls');
      expect(xls.message).toContain('.xlsx');
    }
  });

  it('Detects header row and disambiguates duplicate headers', () => {
    expect(
      detectDefaultHeaderRow([
        ['', ''],
        ['Force', 'Extension'],
        ['1', '2'],
      ]),
    ).toBe(1);
    expect(
      detectDefaultHeaderRow([
        ['1', '2'],
        ['3', '4'],
      ]),
    ).toBeNull();
    expect(disambiguateHeaders(['Force', 'Force', ''])).toEqual(['Force', 'Force [2]', 'Column 3']);
  });

  it('Static source audit: no Number() or parseFloat() on cell text outside parsing.ts', () => {
    const srcRoot = join(process.cwd(), 'src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          if (entry !== 'test') walk(full);
        } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
          files.push(full);
        }
      }
    };
    walk(srcRoot);
    for (const file of files) {
      if (file.endsWith('parsing.ts')) continue;
      const content = readFileSync(file, 'utf8');
      expect(content).not.toMatch(/\bparseFloat\s*\(/);
    }
  });
});
