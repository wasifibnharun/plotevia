import { parseNumericCell, type ExclusionReason } from './parsing';
import { MAX_PLOTTED_POINTS } from './limits';
import type { DataTable, PlotLabProject, SeriesConfig } from './project';

export interface ValidPoint {
  sourceRow: number; // 0-based index into table.rows
  inputRowNumber: number; // 1-based original row number from imported file/table
  x: number;
  y: number;
  xRaw: string;
  yRaw: string;
  yErrPlus: number | null;
  yErrMinus: number | null;
}

export interface ExcludedRow {
  sourceRow: number;
  inputRowNumber: number;
  xRaw: string;
  yRaw: string;
  xNumeric: number | null;
  yNumeric: number | null;
  origin: 'X' | 'Y' | 'X & Y';
  reason: ExclusionReason;
  yReason?: ExclusionReason;
}

export interface SeriesValidationResult {
  seriesId: string;
  points: ValidPoint[];
  excluded: ExcludedRow[];
  reasonCounts: Record<ExclusionReason, number>;
  replicateXCount: number;
  omittedErrorBarCount: number;
  totalRows: number;
}

function emptyReasonCounts(): Record<ExclusionReason, number> {
  return {
    empty: 0,
    'non-numeric': 0,
    'non-finite': 0,
    'separator-ambiguous': 0,
    'out-of-range': 0,
    underflow: 0,
    'date-unsupported': 0,
    boolean: 0,
  };
}

function parseOptionalErrorBar(
  cell: string | number | null | undefined,
  decimalSeparator: '.' | ',',
): { hasMappingValue: boolean; value: number | null; omitted: boolean } {
  if (cell === undefined || cell === null) {
    return { hasMappingValue: false, value: null, omitted: true };
  }
  const parsed = parseNumericCell(cell, decimalSeparator);
  if (!parsed.ok) {
    return { hasMappingValue: true, value: null, omitted: true };
  }
  if (parsed.value < 0 || !Number.isFinite(parsed.value)) {
    return { hasMappingValue: true, value: null, omitted: true };
  }
  return { hasMappingValue: true, value: parsed.value, omitted: false };
}

export function validateSeriesData(
  series: SeriesConfig,
  table: DataTable | undefined,
): SeriesValidationResult {
  const reasonCounts = emptyReasonCounts();
  if (!table) {
    return {
      seriesId: series.id,
      points: [],
      excluded: [],
      reasonCounts,
      replicateXCount: 0,
      omittedErrorBarCount: 0,
      totalRows: 0,
    };
  }

  const decimalSeparator = table.source.decimalSeparator;
  const points: ValidPoint[] = [];
  const excluded: ExcludedRow[] = [];
  const seenX = new Set<number>();
  let replicateXCount = 0;
  let omittedErrorBarCount = 0;

  const defaultStartRow = table.source.headerRowIndex !== null ? table.source.headerRowIndex + 2 : 1;

  for (let r = 0; r < table.rows.length; r++) {
    const row = table.rows[r] ?? [];
    const inputRowNumber = table.rowNumbers?.[r] ?? (defaultStartRow + r);
    const xCell = row[series.xColumn];
    const yCell = row[series.yColumn];

    const xRes = parseNumericCell(xCell, decimalSeparator);
    const yRes = parseNumericCell(yCell, decimalSeparator);

    if (!xRes.ok || !yRes.ok) {
      if (!xRes.ok && !yRes.ok) {
        reasonCounts[xRes.reason]++;
        excluded.push({
          sourceRow: r,
          inputRowNumber,
          xRaw: xRes.rawDisplay,
          yRaw: yRes.rawDisplay,
          xNumeric: null,
          yNumeric: null,
          origin: 'X & Y',
          reason: xRes.reason,
          yReason: yRes.reason,
        });
      } else if (!xRes.ok) {
        reasonCounts[xRes.reason]++;
        excluded.push({
          sourceRow: r,
          inputRowNumber,
          xRaw: xRes.rawDisplay,
          yRaw: yRes.rawDisplay,
          xNumeric: null,
          yNumeric: yRes.ok ? yRes.value : null,
          origin: 'X',
          reason: xRes.reason,
        });
      } else if (!yRes.ok) {
        reasonCounts[yRes.reason]++;
        excluded.push({
          sourceRow: r,
          inputRowNumber,
          xRaw: xRes.rawDisplay,
          yRaw: yRes.rawDisplay,
          xNumeric: xRes.ok ? xRes.value : null,
          yNumeric: null,
          origin: 'Y',
          reason: yRes.reason,
        });
      }
      continue;
    }

    if (seenX.has(xRes.value)) {
      replicateXCount++;
    } else {
      seenX.add(xRes.value);
    }

    let yErrPlus: number | null = null;
    let yErrMinus: number | null = null;

    if (series.errorBars.mode === 'symmetric') {
      const errRes = parseOptionalErrorBar(row[series.errorBars.column], decimalSeparator);
      if (errRes.omitted) {
        omittedErrorBarCount++;
      } else {
        yErrPlus = errRes.value;
        yErrMinus = errRes.value;
      }
    } else if (series.errorBars.mode === 'asymmetric') {
      const plusRes = parseOptionalErrorBar(row[series.errorBars.plusColumn], decimalSeparator);
      const minusRes = parseOptionalErrorBar(row[series.errorBars.minusColumn], decimalSeparator);
      if (plusRes.omitted || minusRes.omitted) {
        omittedErrorBarCount++;
      } else {
        yErrPlus = plusRes.value;
        yErrMinus = minusRes.value;
      }
    }

    points.push({
      sourceRow: r,
      inputRowNumber,
      x: xRes.value,
      y: yRes.value,
      xRaw: xRes.rawDisplay,
      yRaw: yRes.rawDisplay,
      yErrPlus,
      yErrMinus,
    });
  }

  return {
    seriesId: series.id,
    points,
    excluded,
    reasonCounts,
    replicateXCount,
    omittedErrorBarCount,
    totalRows: table.rows.length,
  };
}

export interface ProjectPointLimitStatus {
  totalUsedPoints: number;
  limit: number;
  exceedsLimit: boolean;
}

export function checkProjectPointLimit(
  project: PlotLabProject,
  validations: Map<string, SeriesValidationResult>,
): ProjectPointLimitStatus {
  let totalUsedPoints = 0;
  for (const s of project.series) {
    if (!s.visible) continue;
    const v = validations.get(s.id);
    if (v) totalUsedPoints += v.points.length;
  }
  return {
    totalUsedPoints,
    limit: MAX_PLOTTED_POINTS,
    exceedsLimit: totalUsedPoints > MAX_PLOTTED_POINTS,
  };
}

export function validateLogAxisCompatibility(
  project: PlotLabProject,
  validations: Map<string, SeriesValidationResult>,
  axis: 'x' | 'y',
): { allowed: boolean; nonPositiveCount: number } {
  let nonPositiveCount = 0;
  for (const s of project.series) {
    if (!s.visible) continue;
    const v = validations.get(s.id);
    if (!v) continue;
    for (const pt of v.points) {
      const val = axis === 'x' ? pt.x : pt.y;
      if (val <= 0) {
        nonPositiveCount++;
      }
      if (axis === 'y' && pt.yErrMinus !== null && pt.y - pt.yErrMinus <= 0) {
        // Error bar lower bound could hit <= 0, though point itself is checked strictly
      }
    }
  }
  return {
    allowed: nonPositiveCount === 0,
    nonPositiveCount,
  };
}
