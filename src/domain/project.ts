import { z } from 'zod';
import { APP_IDENTIFIER, APP_NAME, APP_VERSION, SCHEMA_VERSION } from '../config/brand';
import {
  MAX_CELL_CHARS,
  MAX_COLS,
  MAX_EXPORT_SVG_DIM,
  MAX_HEADER_CHARS,
  MAX_NAME_CHARS,
  MAX_PROJECT_BYTES,
  MAX_ROWS,
  MAX_SERIES,
  MAX_TABLES,
  MAX_TITLE_CHARS,
  MAX_UNIT_CHARS,
  MIN_EXPORT_DIM,
} from './limits';

// Disable JIT codegen (`new Function`) so Zod runs cleanly under strict `script-src 'self'` CSP in Firefox.
z.config({ jitless: true });

export type Cell = string | number | null;
export type MarkerShape = 'circle' | 'square' | 'diamond' | 'triangle-up' | 'cross' | 'x';
export type FitKind = 'none' | 'linear' | 'quadratic';
export type ChartTheme = 'lab-paper' | 'modern-dark' | 'presentation';
export type ExportPreset = 'report' | 'slide' | 'square' | 'custom';

const FiniteNumberSchema = z
  .number()
  .refine((v) => Number.isFinite(v), { message: 'Number must be finite (no NaN or Infinity)' });

export const CellSchema = z.union([
  z.string().max(MAX_CELL_CHARS, `Cell text exceeds ${MAX_CELL_CHARS} characters`),
  FiniteNumberSchema,
  z.null(),
]);

export const AxisSchema = z
  .object({
    label: z.string().max(MAX_NAME_CHARS),
    unit: z.string().max(MAX_UNIT_CHARS),
    scale: z.enum(['linear', 'log']),
    min: FiniteNumberSchema.nullable(),
    max: FiniteNumberSchema.nullable(),
  })
  .strict()
  .superRefine((axis, ctx) => {
    if (axis.min !== null && axis.max !== null && axis.min >= axis.max) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Axis min (${axis.min}) must be strictly less than max (${axis.max})`,
      });
    }
    if (axis.scale === 'log') {
      if (axis.min !== null && axis.min <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Log axis min (${axis.min}) must be strictly positive`,
        });
      }
      if (axis.max !== null && axis.max <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Log axis max (${axis.max}) must be strictly positive`,
        });
      }
    }
  });

export type Axis = z.infer<typeof AxisSchema>;

export const TableSourceSchema = z
  .object({
    kind: z.enum(['sample', 'csv', 'paste', 'xlsx', 'blank']),
    fileName: z.string().max(500).nullable(),
    sheetName: z.string().max(200).nullable(),
    headerRowIndex: z.number().int().min(0).max(500).nullable(),
    decimalSeparator: z.enum(['.', ',']),
    encoding: z.string().max(64).nullable(),
  })
  .strict();

export const DataTableSchema = z
  .object({
    id: z.string().min(1).max(100),
    name: z.string().min(1).max(MAX_NAME_CHARS),
    headers: z.array(z.string().max(MAX_HEADER_CHARS)).min(1).max(MAX_COLS),
    rows: z.array(z.array(CellSchema).max(MAX_COLS)).max(MAX_ROWS),
    rowNumbers: z.array(z.number().int().min(1)).max(MAX_ROWS).optional(),
    source: TableSourceSchema,
  })
  .strict()
  .superRefine((table, ctx) => {
    if (table.rowNumbers && table.rowNumbers.length !== table.rows.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Table "${table.name}" rowNumbers length must match rows length`,
      });
    }
  });

export type DataTable = z.infer<typeof DataTableSchema>;

export const ErrorBarsSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('none') }).strict(),
  z.object({ mode: z.literal('symmetric'), column: z.number().int().min(0).max(MAX_COLS - 1) }).strict(),
  z
    .object({
      mode: z.literal('asymmetric'),
      plusColumn: z.number().int().min(0).max(MAX_COLS - 1),
      minusColumn: z.number().int().min(0).max(MAX_COLS - 1),
    })
    .strict(),
]);

export type ErrorBarsConfig = z.infer<typeof ErrorBarsSchema>;

export const SeriesSchema = z
  .object({
    id: z.string().min(1).max(100),
    name: z.string().min(1).max(MAX_NAME_CHARS),
    tableId: z.string().min(1).max(100),
    xColumn: z.number().int().min(0).max(MAX_COLS - 1),
    yColumn: z.number().int().min(0).max(MAX_COLS - 1),
    errorBars: ErrorBarsSchema,
    visible: z.boolean(),
    style: z
      .object({
        color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be #RRGGBB'),
        marker: z.enum(['circle', 'square', 'diamond', 'triangle-up', 'cross', 'x']),
        markerSize: FiniteNumberSchema.min(3).max(16),
        showMarkers: z.boolean(),
        showLine: z.boolean(),
        lineWidth: FiniteNumberSchema.min(0.5).max(6),
      })
      .strict(),
    fit: z
      .object({
        kind: z.enum(['none', 'linear', 'quadratic']),
        visible: z.boolean(),
        showEquationOnChart: z.boolean(),
      })
      .strict(),
  })
  .strict();

export type SeriesConfig = z.infer<typeof SeriesSchema>;

export const PlotLabProjectSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    app: z.literal(APP_IDENTIFIER),
    appVersion: z.string().min(1).max(50),
    id: z.string().min(1).max(100),
    name: z.string().min(1).max(MAX_NAME_CHARS),
    createdAt: z.string().min(1).max(64),
    updatedAt: z.string().min(1).max(64),
    settings: z
      .object({
        significantDigits: z.number().int().min(3).max(10),
      })
      .strict(),
    tables: z.array(DataTableSchema).min(1).max(MAX_TABLES),
    series: z.array(SeriesSchema).max(MAX_SERIES),
    chart: z
      .object({
        title: z.string().max(MAX_TITLE_CHARS),
        x: AxisSchema,
        y: AxisSchema,
        theme: z.enum(['lab-paper', 'modern-dark', 'presentation']),
        legend: z.boolean(),
        grid: z.boolean(),
      })
      .strict(),
    export: z
      .object({
        preset: z.enum(['report', 'slide', 'square', 'custom']),
        width: z.number().int().min(MIN_EXPORT_DIM).max(MAX_EXPORT_SVG_DIM),
        height: z.number().int().min(MIN_EXPORT_DIM).max(MAX_EXPORT_SVG_DIM),
        scale: z.union([z.literal(1), z.literal(2), z.literal(3)]),
        transparent: z.boolean(),
      })
      .strict(),
  })
  .strict()
  .superRefine((project, ctx) => {
    const seenTableIds = new Set<string>();
    for (const t of project.tables) {
      if (seenTableIds.has(t.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate table id "${t.id}"`,
        });
      }
      seenTableIds.add(t.id);
    }

    const seenSeriesIds = new Set<string>();
    const tableMap = new Map(project.tables.map((t) => [t.id, t]));
    for (const s of project.series) {
      if (seenSeriesIds.has(s.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate series id "${s.id}"`,
        });
      }
      seenSeriesIds.add(s.id);
      const table = tableMap.get(s.tableId);
      if (!table) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Series "${s.name}" references missing table "${s.tableId}"`,
        });
        continue;
      }
      const colCount = table.headers.length;
      if (s.xColumn >= colCount || s.yColumn >= colCount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Series "${s.name}" column index out of bounds for table "${table.name}"`,
        });
      }
      if (s.errorBars.mode === 'symmetric' && s.errorBars.column >= colCount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Series "${s.name}" error bar column index out of bounds`,
        });
      }
      if (
        s.errorBars.mode === 'asymmetric' &&
        (s.errorBars.plusColumn >= colCount || s.errorBars.minusColumn >= colCount)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Series "${s.name}" asymmetric error bar column index out of bounds`,
        });
      }
    }
  });

export type PlotLabProject = z.infer<typeof PlotLabProjectSchema>;

export type ParseProjectResult =
  | { ok: true; project: PlotLabProject }
  | { ok: false; code: 'too-large' | 'invalid-json' | 'newer-version' | 'invalid-schema'; message: string };

function containsNonFiniteNumber(value: unknown, depth = 0): boolean {
  if (depth > 64) return true;
  if (typeof value === 'number') {
    return !Number.isFinite(value);
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (containsNonFiniteNumber(value[i], depth + 1)) return true;
    }
    return false;
  }
  if (value !== null && typeof value === 'object') {
    for (const val of Object.values(value)) {
      if (containsNonFiniteNumber(val, depth + 1)) return true;
    }
  }
  return false;
}

export function serializeProject(project: PlotLabProject): string {
  if (containsNonFiniteNumber(project)) {
    throw new Error('Cannot serialize project containing NaN or Infinity.');
  }
  const validated = PlotLabProjectSchema.parse({
    ...project,
    app: APP_IDENTIFIER,
    appVersion: project.appVersion || APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
  });
  const pretty = JSON.stringify(validated, null, 2);
  const encoder = new TextEncoder();
  if (encoder.encode(pretty).byteLength <= MAX_PROJECT_BYTES) {
    return pretty;
  }
  const compact = JSON.stringify(validated);
  const compactBytes = encoder.encode(compact).byteLength;
  if (compactBytes <= MAX_PROJECT_BYTES) {
    return compact;
  }
  throw new Error(
    `Project JSON is ${(compactBytes / (1024 * 1024)).toFixed(1)} MB, which exceeds the 25 MB limit.`,
  );
}

/**
 * Strips unknown keys recursively on known project shapes before strict Zod validation,
 * avoiding recursive deep merge while keeping schema compatibility safe.
 */
function stripUnknownProjectKeys(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const obj = raw as Record<string, unknown>;
  const pick = (src: Record<string, unknown>, keys: string[]): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const k of keys) {
      if (k in src) out[k] = src[k];
    }
    return out;
  };

  const cleaned = pick(obj, [
    'schemaVersion',
    'app',
    'appVersion',
    'id',
    'name',
    'createdAt',
    'updatedAt',
    'settings',
    'tables',
    'series',
    'chart',
    'export',
  ]);

  if (cleaned.settings && typeof cleaned.settings === 'object' && !Array.isArray(cleaned.settings)) {
    cleaned.settings = pick(cleaned.settings as Record<string, unknown>, ['significantDigits']);
  }

  if (Array.isArray(cleaned.tables)) {
    cleaned.tables = cleaned.tables.map((t) => {
      if (!t || typeof t !== 'object' || Array.isArray(t)) return t;
      const tbl = pick(t as Record<string, unknown>, ['id', 'name', 'headers', 'rows', 'rowNumbers', 'source']);
      if (tbl.source && typeof tbl.source === 'object' && !Array.isArray(tbl.source)) {
        tbl.source = pick(tbl.source as Record<string, unknown>, [
          'kind',
          'fileName',
          'sheetName',
          'headerRowIndex',
          'decimalSeparator',
          'encoding',
        ]);
      }
      return tbl;
    });
  }

  if (Array.isArray(cleaned.series)) {
    cleaned.series = cleaned.series.map((s) => {
      if (!s || typeof s !== 'object' || Array.isArray(s)) return s;
      const ser = pick(s as Record<string, unknown>, [
        'id',
        'name',
        'tableId',
        'xColumn',
        'yColumn',
        'errorBars',
        'visible',
        'style',
        'fit',
      ]);
      if (ser.errorBars && typeof ser.errorBars === 'object' && !Array.isArray(ser.errorBars)) {
        ser.errorBars = pick(ser.errorBars as Record<string, unknown>, [
          'mode',
          'column',
          'plusColumn',
          'minusColumn',
        ]);
      }
      if (ser.style && typeof ser.style === 'object' && !Array.isArray(ser.style)) {
        ser.style = pick(ser.style as Record<string, unknown>, [
          'color',
          'marker',
          'markerSize',
          'showMarkers',
          'showLine',
          'lineWidth',
        ]);
      }
      if (ser.fit && typeof ser.fit === 'object' && !Array.isArray(ser.fit)) {
        ser.fit = pick(ser.fit as Record<string, unknown>, [
          'kind',
          'visible',
          'showEquationOnChart',
        ]);
      }
      return ser;
    });
  }

  if (cleaned.chart && typeof cleaned.chart === 'object' && !Array.isArray(cleaned.chart)) {
    const ch = pick(cleaned.chart as Record<string, unknown>, [
      'title',
      'x',
      'y',
      'theme',
      'legend',
      'grid',
    ]);
    if (ch.x && typeof ch.x === 'object' && !Array.isArray(ch.x)) {
      ch.x = pick(ch.x as Record<string, unknown>, ['label', 'unit', 'scale', 'min', 'max']);
    }
    if (ch.y && typeof ch.y === 'object' && !Array.isArray(ch.y)) {
      ch.y = pick(ch.y as Record<string, unknown>, ['label', 'unit', 'scale', 'min', 'max']);
    }
    cleaned.chart = ch;
  }

  if (cleaned.export && typeof cleaned.export === 'object' && !Array.isArray(cleaned.export)) {
    cleaned.export = pick(cleaned.export as Record<string, unknown>, [
      'preset',
      'width',
      'height',
      'scale',
      'transparent',
    ]);
  }

  return cleaned;
}

export function parseProjectJson(rawText: string, byteLength?: number): ParseProjectResult {
  const bytes = byteLength ?? new TextEncoder().encode(rawText).byteLength;
  if (bytes > MAX_PROJECT_BYTES) {
    return {
      ok: false,
      code: 'too-large',
      message: `Project file is ${(bytes / (1024 * 1024)).toFixed(1)} MB, which exceeds the 25 MB limit.`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      code: 'invalid-json',
      message: `This file is not valid JSON and cannot be opened as a ${APP_NAME} project.`,
    };
  }

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const version = (parsed as Record<string, unknown>).schemaVersion;
    if (typeof version === 'number' && version > SCHEMA_VERSION) {
      return {
        ok: false,
        code: 'newer-version',
        message: `Created by a newer ${APP_NAME} (schemaVersion ${version}; this version supports schemaVersion ${SCHEMA_VERSION}).`,
      };
    }
  }

  const stripped = stripUnknownProjectKeys(parsed);
  const res = PlotLabProjectSchema.safeParse(stripped);
  if (!res.success) {
    const firstIssue = res.error.issues[0];
    const path = firstIssue?.path.join('.') || 'project';
    return {
      ok: false,
      code: 'invalid-schema',
      message: `Invalid ${APP_NAME} project at "${path}": ${firstIssue?.message ?? 'schema check failed'}.`,
    };
  }

  return { ok: true, project: res.data };
}
