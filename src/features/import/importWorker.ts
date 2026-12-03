import Papa from 'papaparse';
import readXlsxFile from 'read-excel-file/web-worker';
import { MAX_CELL_CHARS, MAX_COLS, MAX_ROWS } from '../../domain/limits';
import { padRaggedRows } from '../../domain/parsing';
import type { Cell } from '../../domain/project';

export interface WorkerParseRequest {
  id: number;
  kind: 'csv' | 'xlsx';
  text?: string;
  buffer?: ArrayBuffer;
}

export interface ParsedSheetPayload {
  name: string;
  rows: Cell[][];
}

export type WorkerParseResponse =
  | {
      id: number;
      ok: true;
      delimiter: string;
      sheets: ParsedSheetPayload[];
    }
  | {
      id: number;
      ok: false;
      message: string;
    };

function normalizeRawValue(val: unknown): Cell {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return 'Invalid Date';
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'boolean') {
    return val ? 'TRUE' : 'FALSE';
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return String(val);
    return Object.is(val, -0) ? 0 : val;
  }
  const str = String(val);
  if (str.length > MAX_CELL_CHARS) {
    throw new Error(`Cell exceeds maximum length of ${MAX_CELL_CHARS} characters.`);
  }
  return str;
}

function normalizeMatrix(rawRows: unknown[][]): Cell[][] {
  if (rawRows.length > MAX_ROWS) {
    throw new Error(`Sheet has ${rawRows.length.toLocaleString()} rows, exceeding the ${MAX_ROWS.toLocaleString()}-row limit.`);
  }
  const out: Cell[][] = [];
  for (let r = 0; r < rawRows.length; r++) {
    const row = rawRows[r] ?? [];
    if (row.length > MAX_COLS) {
      throw new Error(`Row ${r + 1} has ${row.length} columns, exceeding the ${MAX_COLS}-column limit.`);
    }
    out.push(row.map(normalizeRawValue));
  }
  return padRaggedRows(out, 1);
}

self.onmessage = async (event: MessageEvent<WorkerParseRequest>) => {
  const req = event.data;
  try {
    if (req.kind === 'csv') {
      const text = req.text ?? '';
      const parsed = Papa.parse<string[]>(text, {
        dynamicTyping: false,
        skipEmptyLines: false,
        delimitersToGuess: [',', ';', '\t', '|'],
      });
      if (parsed.errors.length > 0 && parsed.data.length === 0) {
        const firstErr = parsed.errors[0]?.message ?? 'Malformed CSV input.';
        const resp: WorkerParseResponse = { id: req.id, ok: false, message: firstErr };
        self.postMessage(resp);
        return;
      }
      const trimmedTrailing = [...parsed.data];
      if (
        trimmedTrailing.length > 1 &&
        trimmedTrailing[trimmedTrailing.length - 1]!.every((c) => c === '')
      ) {
        trimmedTrailing.pop();
      }
      const rows = normalizeMatrix(trimmedTrailing);
      const resp: WorkerParseResponse = {
        id: req.id,
        ok: true,
        delimiter: parsed.meta.delimiter || ',',
        sheets: [{ name: 'CSV', rows }],
      };
      self.postMessage(resp);
      return;
    }

    if (req.kind === 'xlsx') {
      if (!req.buffer) {
        self.postMessage({ id: req.id, ok: false, message: 'Missing XLSX buffer.' } satisfies WorkerParseResponse);
        return;
      }
      const sheets = await readXlsxFile(req.buffer);
      if (!sheets || sheets.length === 0) {
        self.postMessage({ id: req.id, ok: false, message: 'Workbook contains no readable sheets.' } satisfies WorkerParseResponse);
        return;
      }
      const payload: ParsedSheetPayload[] = sheets.map((s) => ({
        name: s.sheet || 'Sheet',
        rows: normalizeMatrix(s.data),
      }));
      self.postMessage({
        id: req.id,
        ok: true,
        delimiter: '',
        sheets: payload,
      } satisfies WorkerParseResponse);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Import parsing failed.';
    self.postMessage({ id: req.id, ok: false, message: msg } satisfies WorkerParseResponse);
  }
};
