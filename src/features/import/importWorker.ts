import Papa from 'papaparse';
import {
  MAX_CELL_CHARS,
  MAX_COLS,
  MAX_ROWS,
} from '../../domain/limits';
import { padRaggedRows } from '../../domain/parsing';
import type { Cell } from '../../domain/project';
import { inspectAndReadXlsxSheet } from './xlsxSafe';

export interface WorkerParseRequest {
  id: number;
  kind: 'csv' | 'xlsx';
  text?: string;
  buffer?: ArrayBuffer;
  sheetIndex?: number;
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
      sheetNames: string[];
      sheetIndex: number;
      sheets: ParsedSheetPayload[];
    }
  | {
      id: number;
      ok: false;
      message: string;
    };

export function findStructuralCsvError(errors: Papa.ParseError[]): Papa.ParseError | null {
  for (const err of errors) {
    if (
      err.type === 'Quotes' ||
      err.code === 'MissingQuotes' ||
      err.code === 'InvalidQuotes'
    ) {
      return err;
    }
  }
  return null;
}

function normalizeMatrix(rawRows: string[][]): Cell[][] {
  if (rawRows.length > MAX_ROWS) {
    throw new Error(
      `Sheet has ${rawRows.length.toLocaleString()} rows, exceeding the ${MAX_ROWS.toLocaleString()}-row limit.`,
    );
  }
  const out: Cell[][] = [];
  for (let r = 0; r < rawRows.length; r++) {
    const row = rawRows[r] ?? [];
    if (row.length > MAX_COLS) {
      throw new Error(`Row ${r + 1} has ${row.length} columns, exceeding the ${MAX_COLS}-column limit.`);
    }
    const normRow: Cell[] = row.map((cell) => {
      if (cell.length > MAX_CELL_CHARS) {
        throw new Error(`Cell exceeds maximum length of ${MAX_CELL_CHARS} characters.`);
      }
      return cell === '' ? null : cell;
    });
    out.push(normRow);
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
      const quoteErr = findStructuralCsvError(parsed.errors);
      if (quoteErr) {
        const rowHint = typeof quoteErr.row === 'number' ? ` near row ${quoteErr.row + 1}` : '';
        self.postMessage({
          id: req.id,
          ok: false,
          message: `Malformed CSV quotes${rowHint}: ${quoteErr.message}`,
        } satisfies WorkerParseResponse);
        return;
      }
      if (parsed.errors.length > 0 && parsed.data.length === 0) {
        const firstErr = parsed.errors[0]?.message ?? 'Malformed CSV input.';
        self.postMessage({ id: req.id, ok: false, message: firstErr } satisfies WorkerParseResponse);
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
      self.postMessage({
        id: req.id,
        ok: true,
        delimiter: parsed.meta.delimiter || ',',
        sheetNames: ['CSV'],
        sheetIndex: 0,
        sheets: [{ name: 'CSV', rows }],
      } satisfies WorkerParseResponse);
      return;
    }

    if (req.kind === 'xlsx') {
      if (!req.buffer) {
        self.postMessage({ id: req.id, ok: false, message: 'Missing XLSX buffer.' } satisfies WorkerParseResponse);
        return;
      }
      const res = await inspectAndReadXlsxSheet(req.buffer, req.sheetIndex ?? 0);
      self.postMessage({
        id: req.id,
        ok: true,
        delimiter: '',
        sheetNames: res.sheetNames,
        sheetIndex: res.sheetIndex,
        sheets: [{ name: res.sheetName, rows: res.rows }],
      } satisfies WorkerParseResponse);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Import parsing failed.';
    self.postMessage({ id: req.id, ok: false, message: msg } satisfies WorkerParseResponse);
  }
};
