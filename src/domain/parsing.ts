import type { Cell } from './project';
import { MAX_HEADER_CHARS, MAX_HEADER_PREVIEW_ROWS } from './limits';

export type DecimalSeparator = '.' | ',';

export type ExclusionReason =
  | 'empty'
  | 'non-numeric'
  | 'non-finite'
  | 'separator-ambiguous'
  | 'out-of-range'
  | 'underflow'
  | 'date-unsupported'
  | 'boolean';

export type NumericParseResult =
  | { ok: true; value: number; rawDisplay: string }
  | { ok: false; reason: ExclusionReason; rawDisplay: string };

const DECIMAL_POINT_REGEX = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
const DECIMAL_COMMA_REGEX = /^[+-]?(\d+(,\d*)?|,\d+)([eE][+-]?\d+)?$/;

const NON_FINITE_TOKENS = new Set([
  'nan',
  '+nan',
  '-nan',
  'inf',
  '+inf',
  '-inf',
  'infinity',
  '+infinity',
  '-infinity',
  '#div/0!',
  '#n/a',
  '#name?',
  '#null!',
  '#num!',
  '#ref!',
  '#value!',
  '#getting_data',
  '#spill!',
  '#calc!',
]);

const ISO_DATE_REGEX = /^\d{4}-\d{1,2}-\d{1,2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const SLASH_DATE_REGEX = /^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?$/i;

function trimAndNormalizeUnicode(input: string): string {
  // Trim standard whitespace plus U+00A0 (NBSP) and BOM U+FEFF, and map U+2212 (−) to '-'
  return input
    .replace(/^[\s\u00A0\uFEFF]+|[\s\u00A0\uFEFF]+$/g, '')
    .replace(/\u2212/g, '-');
}

function normalizeZero(v: number): number {
  return Object.is(v, -0) || v === 0 ? 0 : v;
}

function hasNonZeroMantissaDigit(numStr: string): boolean {
  const mantissa = numStr.split(/[eE]/)[0] ?? '';
  return /[1-9]/.test(mantissa);
}

/**
 * Strict PRD §4.2 numeric parser.
 * Never calls Number() or parseFloat() on unvalidated strings.
 */
export function parseNumericCell(
  cell: Cell | undefined,
  decimalSeparator: DecimalSeparator = '.',
): NumericParseResult {
  if (cell === undefined || cell === null) {
    return { ok: false, reason: 'empty', rawDisplay: '' };
  }

  if (typeof cell === 'number') {
    if (!Number.isFinite(cell)) {
      return { ok: false, reason: 'non-finite', rawDisplay: String(cell) };
    }
    return { ok: true, value: normalizeZero(cell), rawDisplay: String(cell) };
  }

  const rawDisplay = cell;
  const trimmed = trimAndNormalizeUnicode(cell);

  if (trimmed.length === 0) {
    return { ok: false, reason: 'empty', rawDisplay };
  }

  const lower = trimmed.toLowerCase();
  if (lower === 'true' || lower === 'false') {
    return { ok: false, reason: 'boolean', rawDisplay };
  }

  if (NON_FINITE_TOKENS.has(lower)) {
    return { ok: false, reason: 'non-finite', rawDisplay };
  }

  if (ISO_DATE_REGEX.test(trimmed) || SLASH_DATE_REGEX.test(trimmed)) {
    return { ok: false, reason: 'date-unsupported', rawDisplay };
  }

  if (decimalSeparator === '.') {
    // Detect ambiguous commas in numeric-looking strings (e.g. "1,234", "3,14", "1,234.56")
    if (trimmed.includes(',') && /^[+-]?[\d.,]+([eE][+-]?\d+)?$/.test(trimmed)) {
      return { ok: false, reason: 'separator-ambiguous', rawDisplay };
    }
    if (!DECIMAL_POINT_REGEX.test(trimmed)) {
      return { ok: false, reason: 'non-numeric', rawDisplay };
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      return { ok: false, reason: 'out-of-range', rawDisplay };
    }
    if (parsed === 0 && hasNonZeroMantissaDigit(trimmed)) {
      return { ok: false, reason: 'underflow', rawDisplay };
    }
    return { ok: true, value: normalizeZero(parsed), rawDisplay };
  } else {
    // Decimal-comma mode: dots in numeric-looking text are ambiguous (thousands or decimal point)
    if (trimmed.includes('.') && /^[+-]?[\d.,]+([eE][+-]?\d+)?$/.test(trimmed)) {
      return { ok: false, reason: 'separator-ambiguous', rawDisplay };
    }
    if (!DECIMAL_COMMA_REGEX.test(trimmed)) {
      return { ok: false, reason: 'non-numeric', rawDisplay };
    }
    const normalized = trimmed.replace(',', '.');
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) {
      return { ok: false, reason: 'out-of-range', rawDisplay };
    }
    if (parsed === 0 && hasNonZeroMantissaDigit(normalized)) {
      return { ok: false, reason: 'underflow', rawDisplay };
    }
    return { ok: true, value: normalizeZero(parsed), rawDisplay };
  }
}

export interface DecodedTextResult {
  text: string;
  encoding: 'utf-8' | 'utf-8-bom' | 'utf-16le' | 'utf-16be' | 'windows-1252';
  fallbackWarning: boolean;
}

export function decodeTextBytes(bytes: Uint8Array): DecodedTextResult {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    const decoder = new TextDecoder('utf-8', { fatal: false });
    return {
      text: decoder.decode(bytes.subarray(3)),
      encoding: 'utf-8-bom',
      fallbackWarning: false,
    };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    const decoder = new TextDecoder('utf-16le', { fatal: false });
    return {
      text: decoder.decode(bytes.subarray(2)),
      encoding: 'utf-16le',
      fallbackWarning: false,
    };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    const decoder = new TextDecoder('utf-16be', { fatal: false });
    return {
      text: decoder.decode(bytes.subarray(2)),
      encoding: 'utf-16be',
      fallbackWarning: false,
    };
  }

  try {
    const strictUtf8 = new TextDecoder('utf-8', { fatal: true });
    return {
      text: strictUtf8.decode(bytes),
      encoding: 'utf-8',
      fallbackWarning: false,
    };
  } catch {
    const win1252 = new TextDecoder('windows-1252');
    return {
      text: win1252.decode(bytes),
      encoding: 'windows-1252',
      fallbackWarning: true,
    };
  }
}

export type FileSignatureCheck =
  | { ok: true; kind: 'zip-xlsx' }
  | { ok: false; kind: 'legacy-xls' | 'invalid-signature'; message: string };

export function checkXlsxSignature(bytes: Uint8Array): FileSignatureCheck {
  if (bytes.length < 4) {
    return {
      ok: false,
      kind: 'invalid-signature',
      message: 'File is too small or corrupt to be a valid .xlsx workbook.',
    };
  }
  // Legacy OLE2 .xls: D0 CF 11 E0
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    return {
      ok: false,
      kind: 'legacy-xls',
      message: 'Legacy .xls binary format is not supported — save as .xlsx or CSV.',
    };
  }
  // ZIP header for modern .xlsx: 50 4B 03 04
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return { ok: true, kind: 'zip-xlsx' };
  }
  return {
    ok: false,
    kind: 'invalid-signature',
    message: 'File signature does not match a valid .xlsx workbook.',
  };
}

/**
 * Default header row: first non-empty row within the first 50 rows that contains
 * at least one non-numeric, non-empty cell. Returns null if all rows look purely numeric.
 */
export function detectDefaultHeaderRow(
  rows: Cell[][],
  decimalSeparator: DecimalSeparator = '.',
): number | null {
  const limit = Math.min(rows.length, MAX_HEADER_PREVIEW_ROWS);
  for (let r = 0; r < limit; r++) {
    const row = rows[r];
    if (!row) continue;
    const hasNonEmpty = row.some((c) => c !== null && String(c).trim().length > 0);
    if (!hasNonEmpty) continue;
    const hasNonNumericText = row.some((c) => {
      if (c === null) return false;
      const res = parseNumericCell(c, decimalSeparator);
      return !res.ok && res.reason !== 'empty';
    });
    if (hasNonNumericText) {
      return r;
    }
  }
  return null;
}

export function disambiguateHeaders(
  rawHeaders: string[],
  maxLen = MAX_HEADER_CHARS,
): string[] {
  const counts = new Map<string, number>();
  const totals = new Map<string, number>();
  const used = new Set<string>();
  const clipped = rawHeaders.map((h, i) => ((h ?? '').trim() || `Column ${i + 1}`).slice(0, maxLen));

  for (const base of clipped) {
    totals.set(base, (totals.get(base) ?? 0) + 1);
  }

  return clipped.map((base) => {
    if ((totals.get(base) ?? 0) <= 1 && !used.has(base)) {
      used.add(base);
      return base;
    }
    let idx = (counts.get(base) ?? 0) + 1;
    let candidate = idx === 1 ? base : `${base.slice(0, Math.max(1, maxLen - ` [${idx}]`.length))} [${idx}]`;
    while (used.has(candidate)) {
      idx++;
      const suffix = ` [${idx}]`;
      candidate = `${base.slice(0, Math.max(1, maxLen - suffix.length))}${suffix}`;
    }
    counts.set(base, idx);
    used.add(candidate);
    return candidate;
  });
}

export function padRaggedRows(rows: Cell[][], minCols = 1): Cell[][] {
  let maxCols = minCols;
  for (const r of rows) {
    if (r.length > maxCols) maxCols = r.length;
  }
  return rows.map((r) => {
    if (r.length === maxCols) return [...r];
    const padded = [...r];
    while (padded.length < maxCols) padded.push(null);
    return padded;
  });
}

export function formatExclusionReason(reason: ExclusionReason): string {
  switch (reason) {
    case 'empty':
      return 'Empty cell';
    case 'non-numeric':
      return 'Non-numeric text';
    case 'non-finite':
      return 'Non-finite or spreadsheet error';
    case 'separator-ambiguous':
      return 'Ambiguous decimal/thousands separator (choose decimal-comma mode or remove thousands separators)';
    case 'out-of-range':
      return 'Number overflows finite double precision';
    case 'underflow':
      return 'Non-zero value underflows to zero';
    case 'date-unsupported':
      return 'Date/time values are not supported as numeric axes';
    case 'boolean':
      return 'Boolean value is not numeric';
  }
}
