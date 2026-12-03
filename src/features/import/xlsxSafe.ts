import { readSheet } from 'read-excel-file/web-worker';
import {
  MAX_CELL_CHARS,
  MAX_COLS,
  MAX_ROWS,
  MAX_XLSX_ENTRIES,
  MAX_XLSX_EXPANDED_BYTES,
} from '../../domain/limits';
import { padRaggedRows } from '../../domain/parsing';
import type { Cell } from '../../domain/project';

interface ZipEntryMeta {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LFH_SIG = 0x04034b50;

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]! |
      (bytes[offset + 1]! << 8) |
      (bytes[offset + 2]! << 16) |
      (bytes[offset + 3]! << 24)) >>>
    0
  );
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseZipDirectory(bytes: Uint8Array): {
  entries: Map<string, ZipEntryMeta>;
  totalDeclaredUncompressed: number;
} {
  // Search backwards for End of Central Directory (max 64 KB comment)
  const minPos = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (readUint32LE(bytes, i) === EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid or corrupt .xlsx archive (missing ZIP central directory).');
  }

  const totalEntries = readUint16LE(bytes, eocdOffset + 10);
  const cdSize = readUint32LE(bytes, eocdOffset + 12);
  const cdOffset = readUint32LE(bytes, eocdOffset + 16);

  if (totalEntries > MAX_XLSX_ENTRIES) {
    throw new Error(
      `Workbook archive has ${totalEntries} entries, exceeding the ${MAX_XLSX_ENTRIES}-entry safety limit.`,
    );
  }
  if (cdOffset + cdSize > bytes.length) {
    throw new Error('Corrupt .xlsx archive (central directory out of bounds).');
  }

  const decoder = new TextDecoder('utf-8', { fatal: false });
  const entries = new Map<string, ZipEntryMeta>();
  let totalDeclaredUncompressed = 0;
  let pos = cdOffset;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (pos + 46 > bytes.length || readUint32LE(bytes, pos) !== CD_SIG) {
      throw new Error('Corrupt .xlsx archive (invalid central directory entry).');
    }
    const compressionMethod = readUint16LE(bytes, pos + 10);
    const compressedSize = readUint32LE(bytes, pos + 20);
    const uncompressedSize = readUint32LE(bytes, pos + 24);
    const nameLen = readUint16LE(bytes, pos + 28);
    const extraLen = readUint16LE(bytes, pos + 30);
    const commentLen = readUint16LE(bytes, pos + 32);
    const localHeaderOffset = readUint32LE(bytes, pos + 42);

    if (uncompressedSize === 0xffffffff || compressedSize === 0xffffffff) {
      throw new Error('ZIP64 workbooks exceeding 4 GB are not supported.');
    }

    totalDeclaredUncompressed += uncompressedSize;
    if (totalDeclaredUncompressed > MAX_XLSX_EXPANDED_BYTES) {
      throw new Error(
        `Workbook expanded size exceeds ${(MAX_XLSX_EXPANDED_BYTES / (1024 * 1024)).toFixed(0)} MB safety limit.`,
      );
    }

    const nameStart = pos + 46;
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    entries.set(name, {
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });

    pos = nameStart + nameLen + extraLen + commentLen;
  }

  return { entries, totalDeclaredUncompressed };
}

async function readZipEntryText(
  bytes: Uint8Array,
  entry: ZipEntryMeta,
  maxBytesRemaining: { value: number },
): Promise<string> {
  const off = entry.localHeaderOffset;
  if (off + 30 > bytes.length || readUint32LE(bytes, off) !== LFH_SIG) {
    throw new Error(`Corrupt .xlsx entry header for "${entry.name}".`);
  }
  const nameLen = readUint16LE(bytes, off + 26);
  const extraLen = readUint16LE(bytes, off + 28);
  const dataStart = off + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > bytes.length) {
    throw new Error(`Truncated .xlsx entry "${entry.name}".`);
  }

  const compressedSlice = bytes.subarray(dataStart, dataEnd);
  let outBytes: Uint8Array;

  if (entry.compressionMethod === 0) {
    if (compressedSlice.byteLength > maxBytesRemaining.value) {
      throw new Error('Workbook expanded XML size exceeds safety limit.');
    }
    maxBytesRemaining.value -= compressedSlice.byteLength;
    outBytes = compressedSlice;
  } else if (entry.compressionMethod === 8) {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(compressedSlice.byteLength);
    copy.set(compressedSlice);
    const writePromise = writer.write(copy).then(() => writer.close());
    const reader = ds.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytesRemaining.value) {
            throw new Error('Workbook expanded XML size exceeds safety limit.');
          }
          chunks.push(value);
        }
      }
      await writePromise;
    } finally {
      reader.releaseLock();
    }

    maxBytesRemaining.value -= total;
    outBytes = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      outBytes.set(c, offset);
      offset += c.byteLength;
    }
  } else {
    throw new Error(`Unsupported compression method (${entry.compressionMethod}) in .xlsx archive.`);
  }

  return new TextDecoder('utf-8', { fatal: false }).decode(outBytes);
}

function getAttr(tag: string, attrName: string): string | null {
  const escaped = attrName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*("([^"]*)"|'([^']*)')`);
  const m = re.exec(tag);
  return m ? decodeXmlEntities(m[2] ?? m[3] ?? '') : null;
}

function parseWorkbookSheets(
  workbookXml: string,
  relsXml: string | null,
): Array<{ name: string; entryPath: string }> {
  const relMap = new Map<string, string>();
  if (relsXml) {
    const relTagRegex = /<Relationship\b[^>]*>/gi;
    let m: RegExpExecArray | null;
    while ((m = relTagRegex.exec(relsXml)) !== null) {
      const id = getAttr(m[0], 'Id');
      const target = getAttr(m[0], 'Target');
      if (id && target) {
        const normalized = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^(\.\/)+/, '')}`;
        relMap.set(id, normalized);
      }
    }
  }

  const sheets: Array<{ name: string; entryPath: string }> = [];
  const sheetTagRegex = /<sheet\b[^>]*>/gi;
  let sm: RegExpExecArray | null;
  let seq = 0;
  while ((sm = sheetTagRegex.exec(workbookXml)) !== null) {
    seq += 1;
    const name = getAttr(sm[0], 'name') || `Sheet ${seq}`;
    const rId = getAttr(sm[0], 'r:id') ?? getAttr(sm[0], 'id');
    const entryPath = (rId && relMap.get(rId)) || `xl/worksheets/sheet${seq}.xml`;
    sheets.push({ name, entryPath });
  }
  return sheets;
}

function colLettersToZeroIndex(letters: string): number {
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

function extractFormulaErrorCells(sheetXml: string): Map<string, string> {
  const errors = new Map<string, string>();
  // Match <c ... t="e" ...> ... <v>#DIV/0!</v> ... </c> (or self-closing/empty <v>)
  const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/gi;
  let m: RegExpExecArray | null;
  while ((m = cellRegex.exec(sheetXml)) !== null) {
    const attrs = m[1] ?? '';
    const tAttr = getAttr(`<c ${attrs}>`, 't');
    if (tAttr !== 'e') continue;
    const ref = getAttr(`<c ${attrs}>`, 'r');
    if (!ref) continue;
    const refMatch = /^([A-Z]+)(\d+)$/i.exec(ref);
    if (!refMatch) continue;
    const colIdx = colLettersToZeroIndex(refMatch[1]!.toUpperCase());
    const rowIdx = Number(refMatch[2]) - 1;
    if (rowIdx < 0 || colIdx < 0) continue;

    const inner = m[2] ?? '';
    const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/i.exec(inner);
    const errText = vMatch ? decodeXmlEntities(vMatch[1] ?? '').trim() : '';
    errors.set(`${rowIdx}:${colIdx}`, errText || '#ERROR!');
  }
  return errors;
}

export function normalizeRawValue(val: unknown): Cell {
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

export function normalizeBoundedMatrix(rawRows: unknown[][]): Cell[][] {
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
    out.push(row.map(normalizeRawValue));
  }
  return padRaggedRows(out, 1);
}

export interface SafeXlsxSheetResult {
  sheetNames: string[];
  sheetIndex: number;
  sheetName: string;
  rows: Cell[][];
}

export async function inspectAndReadXlsxSheet(
  buffer: ArrayBuffer,
  sheetIndex = 0,
): Promise<SafeXlsxSheetResult> {
  const bytes = new Uint8Array(buffer);
  const { entries } = parseZipDirectory(bytes);
  const budget = { value: MAX_XLSX_EXPANDED_BYTES };

  const workbookEntry = entries.get('xl/workbook.xml');
  if (!workbookEntry) {
    throw new Error('Invalid .xlsx workbook: missing xl/workbook.xml.');
  }
  const workbookXml = await readZipEntryText(bytes, workbookEntry, budget);
  const relsEntry = entries.get('xl/_rels/workbook.xml.rels');
  const relsXml = relsEntry ? await readZipEntryText(bytes, relsEntry, budget) : null;

  const sheets = parseWorkbookSheets(workbookXml, relsXml);
  if (sheets.length === 0) {
    throw new Error('Workbook contains no readable sheets.');
  }
  if (sheetIndex < 0 || sheetIndex >= sheets.length) {
    throw new Error(`Sheet index ${sheetIndex + 1} out of range (1..${sheets.length}).`);
  }

  const targetSheet = sheets[sheetIndex]!;
  const sheetEntry = entries.get(targetSheet.entryPath);
  if (!sheetEntry) {
    throw new Error(`Worksheet "${targetSheet.name}" XML entry "${targetSheet.entryPath}" not found.`);
  }

  // Decompress ONLY the requested worksheet XML within the remaining expanded-byte cap
  const sheetXml = await readZipEntryText(bytes, sheetEntry, budget);
  const errorCells = extractFormulaErrorCells(sheetXml);

  // Parse ONLY the requested worksheet via read-excel-file/web-worker `readSheet`
  const rawRows = await readSheet(bytes, targetSheet.name);

  if (rawRows.length > MAX_ROWS) {
    throw new Error(
      `Sheet "${targetSheet.name}" has ${rawRows.length.toLocaleString()} rows, exceeding the ${MAX_ROWS.toLocaleString()}-row limit.`,
    );
  }

  const mergedRows: unknown[][] = rawRows.map((r) => [...r]);
  for (const [key, errToken] of errorCells) {
    const [rStr, cStr] = key.split(':');
    const r = Number(rStr);
    const c = Number(cStr);
    if (r >= MAX_ROWS || c >= MAX_COLS) continue;
    while (mergedRows.length <= r) mergedRows.push([]);
    const row = mergedRows[r]!;
    while (row.length <= c) row.push(null);
    if (row[c] === null || row[c] === undefined || row[c] === '') {
      row[c] = errToken;
    }
  }

  return {
    sheetNames: sheets.map((s) => s.name),
    sheetIndex,
    sheetName: targetSheet.name,
    rows: normalizeBoundedMatrix(mergedRows),
  };
}
