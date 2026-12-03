import Papa from 'papaparse';
import {
  MAX_CELL_CHARS,
  MAX_COLS,
  MAX_CSV_BYTES,
  MAX_PASTE_BYTES,
  MAX_ROWS,
  MAX_XLSX_BYTES,
  WORKER_THRESHOLD_BYTES,
  WORKER_TIMEOUT_MS,
} from '../../domain/limits';
import {
  checkXlsxSignature,
  decodeTextBytes,
  padRaggedRows,
} from '../../domain/parsing';
import type { Cell } from '../../domain/project';
import {
  findStructuralCsvError,
  type ParsedSheetPayload,
  type WorkerParseRequest,
  type WorkerParseResponse,
} from './importWorker';

export interface ImportParseOutput {
  kind: 'paste' | 'csv' | 'xlsx';
  fileName: string | null;
  encoding: string | null;
  encodingWarning: boolean;
  delimiter: string;
  sheetNames: string[];
  sheets: Array<ParsedSheetPayload | null>;
}

function normalizeSmallRows(rawRows: string[][]): Cell[][] {
  const trimmedTrailing = [...rawRows];
  if (
    trimmedTrailing.length > 1 &&
    trimmedTrailing[trimmedTrailing.length - 1]!.every((c) => c === '')
  ) {
    trimmedTrailing.pop();
  }
  if (trimmedTrailing.length > MAX_ROWS) {
    throw new Error(
      `Input has ${trimmedTrailing.length.toLocaleString()} rows, exceeding the ${MAX_ROWS.toLocaleString()}-row limit.`,
    );
  }
  const out: Cell[][] = [];
  for (let r = 0; r < trimmedTrailing.length; r++) {
    const row = trimmedTrailing[r] ?? [];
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

export function parseCsvTextSync(text: string): { delimiter: string; rows: Cell[][] } {
  const parsed = Papa.parse<string[]>(text, {
    dynamicTyping: false,
    skipEmptyLines: false,
    delimitersToGuess: [',', ';', '\t', '|'],
  });
  const quoteErr = findStructuralCsvError(parsed.errors);
  if (quoteErr) {
    const rowHint = typeof quoteErr.row === 'number' ? ` near row ${quoteErr.row + 1}` : '';
    throw new Error(`Malformed CSV quotes${rowHint}: ${quoteErr.message}`);
  }
  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error(parsed.errors[0]?.message ?? 'Could not parse delimited text.');
  }
  return {
    delimiter: parsed.meta.delimiter || ',',
    rows: normalizeSmallRows(parsed.data),
  };
}

let workerSeq = 0;

function runWorkerTask(
  req: Omit<WorkerParseRequest, 'id'>,
  signal?: AbortSignal,
): Promise<{ delimiter: string; sheetNames: string[]; sheets: ParsedSheetPayload[] }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Import cancelled.'));
      return;
    }

    const worker = new Worker(new URL('./importWorker.ts', import.meta.url), {
      type: 'module',
    });
    const id = ++workerSeq;
    let settled = false;
    let timer: ReturnType<typeof globalThis.setTimeout> | undefined;

    const cleanup = () => {
      if (timer !== undefined) {
        globalThis.clearTimeout(timer);
        timer = undefined;
      }
      if (signal) signal.removeEventListener('abort', onAbort);
      worker.terminate();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Import cancelled.'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    timer = globalThis.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('File too large/complex or corrupt (15s parser timeout exceeded).'));
    }, WORKER_TIMEOUT_MS);

    worker.onmessage = (ev: MessageEvent<WorkerParseResponse>) => {
      if (settled || ev.data.id !== id) return;
      settled = true;
      cleanup();
      if (!ev.data.ok) {
        reject(new Error(ev.data.message));
      } else {
        resolve({
          delimiter: ev.data.delimiter,
          sheetNames: ev.data.sheetNames,
          sheets: ev.data.sheets,
        });
      }
    };

    worker.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('File too large/complex or corrupt (worker failed).'));
    };

    const transfer = req.buffer ? [req.buffer] : [];
    worker.postMessage({ ...req, id } satisfies WorkerParseRequest, transfer);
  });
}

export async function parsePastedText(text: string): Promise<ImportParseOutput> {
  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes > MAX_PASTE_BYTES) {
    throw new Error(
      `Pasted text is ${(bytes / (1024 * 1024)).toFixed(1)} MB, exceeding the 5 MB paste limit.`,
    );
  }
  if (!text.trim()) {
    throw new Error('Paste box is empty. Paste tab- or comma-separated spreadsheet cells first.');
  }
  const { delimiter, rows } = parseCsvTextSync(text);
  return {
    kind: 'paste',
    fileName: null,
    encoding: 'utf-8',
    encodingWarning: false,
    delimiter,
    sheetNames: ['Pasted data'],
    sheets: [{ name: 'Pasted data', rows }],
  };
}

export async function parseXlsxSheet(
  file: File,
  sheetIndex: number,
  signal?: AbortSignal,
): Promise<{ sheetNames: string[]; sheet: ParsedSheetPayload }> {
  if (signal?.aborted) {
    throw new Error('Import cancelled.');
  }
  if (file.size > MAX_XLSX_BYTES) {
    throw new Error(
      `Workbook "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB, exceeding the 10 MB XLSX limit.`,
    );
  }
  const buf = await file.arrayBuffer();
  if (signal?.aborted) {
    throw new Error('Import cancelled.');
  }
  const bytes = new Uint8Array(buf);
  const sig = checkXlsxSignature(bytes);
  if (!sig.ok) {
    throw new Error(sig.message);
  }
  const result = await runWorkerTask({ kind: 'xlsx', buffer: buf, sheetIndex }, signal);
  const sheet = result.sheets[0];
  if (!sheet) {
    throw new Error('Selected worksheet is empty or unreadable.');
  }
  return { sheetNames: result.sheetNames, sheet };
}

export async function parseImportedFile(
  file: File,
  signal?: AbortSignal,
): Promise<ImportParseOutput> {
  if (signal?.aborted) {
    throw new Error('Import cancelled.');
  }

  const lowerName = file.name.toLowerCase();
  const isXlsx = lowerName.endsWith('.xlsx');
  const isXls = lowerName.endsWith('.xls');

  if (isXls) {
    throw new Error('Legacy .xls binary format is not supported — save as .xlsx or CSV.');
  }

  if (isXlsx) {
    const first = await parseXlsxSheet(file, 0, signal);
    const sheets: Array<ParsedSheetPayload | null> = first.sheetNames.map((_, idx) =>
      idx === 0 ? first.sheet : null,
    );
    return {
      kind: 'xlsx',
      fileName: file.name,
      encoding: null,
      encodingWarning: false,
      delimiter: '',
      sheetNames: first.sheetNames,
      sheets,
    };
  }

  // CSV / TSV / TXT path
  if (file.size > MAX_CSV_BYTES) {
    throw new Error(
      `File "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB, exceeding the 10 MB CSV/TSV limit.`,
    );
  }

  const buf = await file.arrayBuffer();
  if (signal?.aborted) {
    throw new Error('Import cancelled.');
  }
  const bytes = new Uint8Array(buf);
  if (bytes.length >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    throw new Error('This appears to be a legacy binary .xls file, not CSV text.');
  }

  const decoded = decodeTextBytes(bytes);
  if (!decoded.text.trim()) {
    throw new Error(`File "${file.name}" contains no data.`);
  }

  if (file.size > WORKER_THRESHOLD_BYTES) {
    const result = await runWorkerTask({ kind: 'csv', text: decoded.text }, signal);
    return {
      kind: 'csv',
      fileName: file.name,
      encoding: decoded.encoding,
      encodingWarning: decoded.fallbackWarning,
      delimiter: result.delimiter,
      sheetNames: [file.name],
      sheets: result.sheets.map((s) => ({ ...s, name: file.name })),
    };
  }

  const syncRes = parseCsvTextSync(decoded.text);
  return {
    kind: 'csv',
    fileName: file.name,
    encoding: decoded.encoding,
    encodingWarning: decoded.fallbackWarning,
    delimiter: syncRes.delimiter,
    sheetNames: [file.name],
    sheets: [{ name: file.name, rows: syncRes.rows }],
  };
}
