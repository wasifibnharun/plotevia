import { APP_VERSION } from '../config/brand';
import {
  formatCenteredQuadraticEquation,
  formatCoefficientUnit,
  formatFitEquation,
  formatSignificant,
  type FitResult,
} from './numerics';
import { APP_NAME } from '../config/brand';
import { formatExclusionReason } from './parsing';
import type { PlotLabProject } from './project';
import type { SeriesValidationResult } from './validation';

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Protects text cells against spreadsheet formula injection (=, +, -, @, TAB, CR).
 * Numeric fields are NEVER passed through this helper, preserving negative numbers.
 */
export function sanitizeCsvTextField(text: string): string {
  if (FORMULA_PREFIX_REGEX.test(text)) {
    return `'${text}`;
  }
  return text;
}

function escapeCsvCell(raw: string): string {
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function formatNumberExact(v: number | null): string {
  if (v === null) return '';
  const clean = Object.is(v, -0) ? 0 : v;
  return String(clean);
}

/**
 * Long-format RFC 4180 CSV export with UTF-8 BOM and CRLF line endings.
 * Columns: series,source_row,x,y,y_err_plus,y_err_minus,status,reason
 */
export function exportLongFormatCsv(
  project: PlotLabProject,
  validations: Map<string, SeriesValidationResult>,
  includeExcluded = true,
): string {
  const lines: string[] = ['series,source_row,x,y,y_err_plus,y_err_minus,status,reason'];

  for (const series of project.series) {
    const validation = validations.get(series.id);
    if (!validation) continue;

    // Interleave in sourceRow order for deterministic, readable output
    const usedByRow = new Map(validation.points.map((pt) => [pt.sourceRow, pt]));
    const exclByRow = new Map(validation.excluded.map((ex) => [ex.sourceRow, ex]));

    for (let r = 0; r < validation.totalRows; r++) {
      const pt = usedByRow.get(r);
      if (pt) {
        const rowFields = [
          escapeCsvCell(sanitizeCsvTextField(series.name)),
          String(pt.inputRowNumber),
          formatNumberExact(pt.x),
          formatNumberExact(pt.y),
          formatNumberExact(pt.yErrPlus),
          formatNumberExact(pt.yErrMinus),
          'used',
          '',
        ];
        lines.push(rowFields.join(','));
        continue;
      }

      const ex = exclByRow.get(r);
      if (ex && includeExcluded) {
        const reasonText =
          ex.origin === 'X & Y' && ex.yReason
            ? `${ex.origin}: ${ex.reason} / ${ex.yReason}`
            : `${ex.origin}: ${ex.reason}`;
        const xCellStr =
          ex.xNumeric !== null
            ? formatNumberExact(ex.xNumeric)
            : escapeCsvCell(sanitizeCsvTextField(ex.xRaw));
        const yCellStr =
          ex.yNumeric !== null
            ? formatNumberExact(ex.yNumeric)
            : escapeCsvCell(sanitizeCsvTextField(ex.yRaw));
        const rowFields = [
          escapeCsvCell(sanitizeCsvTextField(series.name)),
          String(ex.inputRowNumber),
          xCellStr,
          yCellStr,
          '',
          '',
          'excluded',
          escapeCsvCell(sanitizeCsvTextField(reasonText)),
        ];
        lines.push(rowFields.join(','));
      }
    }
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export interface AnalysisSummarySeriesJson {
  seriesId: string;
  seriesName: string;
  fitKind: string;
  status: 'fitted' | 'not-selected' | 'failed';
  method: 'unweighted OLS; error bars not used in fit';
  nUsed: number;
  nExcluded: number;
  exclusionsByReason: Record<string, number>;
  replicateXCount: number;
  omittedErrorBarCount: number;
  fitRange: [number, number] | null;
  equationDisplay: string | null;
  centeredEquationDisplay: string | null;
  coefficients: Record<string, { fullPrecision: number | null; display: string | null; unit: string; standardError: number | null }>;
  r2: number | null;
  r2Display: string | null;
  r2Reason: string | null;
  warnings: string[];
  failureMessage: string | null;
}

export interface AnalysisSummaryJson {
  appVersion: string;
  generatedAt: string;
  projectName: string;
  axes: {
    xLabel: string;
    xUnit: string;
    yLabel: string;
    yUnit: string;
  };
  series: AnalysisSummarySeriesJson[];
}

export function buildAnalysisSummaryJson(
  project: PlotLabProject,
  validations: Map<string, SeriesValidationResult>,
  fits: Map<string, FitResult>,
  generatedAt = new Date().toISOString(),
): AnalysisSummaryJson {
  const sig = project.settings.significantDigits;
  const xUnit = project.chart.x.unit;
  const yUnit = project.chart.y.unit;

  const seriesSummaries: AnalysisSummarySeriesJson[] = project.series.map(
    (s): AnalysisSummarySeriesJson => {
      const val = validations.get(s.id);
    const fit = fits.get(s.id);
    const nUsed = val?.points.length ?? 0;
    const nExcluded = val?.excluded.length ?? 0;
    const exclusionsByReason: Record<string, number> = {};
    if (val) {
      for (const [k, count] of Object.entries(val.reasonCounts)) {
        if (count > 0) exclusionsByReason[k] = count;
      }
    }

    if (!fit || fit.kind === 'none') {
      return {
        seriesId: s.id,
        seriesName: s.name,
        fitKind: s.fit.kind,
        status: 'not-selected',
        method: 'unweighted OLS; error bars not used in fit',
        nUsed,
        nExcluded,
        exclusionsByReason,
        replicateXCount: val?.replicateXCount ?? 0,
        omittedErrorBarCount: val?.omittedErrorBarCount ?? 0,
        fitRange: null,
        equationDisplay: null,
        centeredEquationDisplay: null,
        coefficients: {},
        r2: null,
        r2Display: null,
        r2Reason: null,
        warnings: [],
        failureMessage: null,
      };
    }

    if (!fit.ok) {
      return {
        seriesId: s.id,
        seriesName: s.name,
        fitKind: fit.kind,
        status: 'failed',
        method: 'unweighted OLS; error bars not used in fit',
        nUsed,
        nExcluded,
        exclusionsByReason,
        replicateXCount: val?.replicateXCount ?? 0,
        omittedErrorBarCount: val?.omittedErrorBarCount ?? 0,
        fitRange: null,
        equationDisplay: null,
        centeredEquationDisplay: null,
        coefficients: {},
        r2: null,
        r2Display: null,
        r2Reason: null,
        warnings: [],
        failureMessage: fit.message,
      };
    }

    if (fit.kind === 'linear') {
      return {
        seriesId: s.id,
        seriesName: s.name,
        fitKind: 'linear',
        status: 'fitted',
        method: 'unweighted OLS; error bars not used in fit',
        nUsed: fit.n,
        nExcluded,
        exclusionsByReason,
        replicateXCount: val?.replicateXCount ?? 0,
        omittedErrorBarCount: val?.omittedErrorBarCount ?? 0,
        fitRange: fit.xRange,
        equationDisplay: formatFitEquation(fit, sig),
        centeredEquationDisplay: null,
        coefficients: {
          slope: {
            fullPrecision: fit.slope,
            display: formatSignificant(fit.slope, sig),
            unit: formatCoefficientUnit('slope', xUnit, yUnit),
            standardError: fit.seSlope,
          },
          intercept: {
            fullPrecision: fit.intercept,
            display: formatSignificant(fit.intercept, sig),
            unit: formatCoefficientUnit('intercept', xUnit, yUnit),
            standardError: fit.seIntercept,
          },
        },
        r2: fit.r2,
        r2Display: fit.r2 === null ? null : formatSignificant(fit.r2, sig),
        r2Reason: fit.r2Reason,
        warnings: fit.warnings.map((w) => w.message),
        failureMessage: null,
      };
    }

    return {
      seriesId: s.id,
      seriesName: s.name,
      fitKind: 'quadratic',
      status: 'fitted',
      method: 'unweighted OLS; error bars not used in fit',
      nUsed: fit.n,
      nExcluded,
      exclusionsByReason,
      replicateXCount: val?.replicateXCount ?? 0,
      omittedErrorBarCount: val?.omittedErrorBarCount ?? 0,
      fitRange: fit.xRange,
      equationDisplay: formatFitEquation(fit, sig),
      centeredEquationDisplay: formatCenteredQuadraticEquation(fit, sig),
      coefficients: {
        a: {
          fullPrecision: fit.a,
          display: fit.a === null ? null : formatSignificant(fit.a, sig),
          unit: formatCoefficientUnit('quad-a', xUnit, yUnit),
          standardError: fit.seA,
        },
        b: {
          fullPrecision: fit.b,
          display: fit.b === null ? null : formatSignificant(fit.b, sig),
          unit: formatCoefficientUnit('quad-b', xUnit, yUnit),
          standardError: fit.seB,
        },
        c: {
          fullPrecision: fit.c,
          display: fit.c === null ? null : formatSignificant(fit.c, sig),
          unit: formatCoefficientUnit('quad-c', xUnit, yUnit),
          standardError: fit.seC,
        },
      },
      r2: fit.r2,
      r2Display: fit.r2 === null ? null : formatSignificant(fit.r2, sig),
      r2Reason: fit.r2Reason,
      warnings: fit.warnings.map((w) => w.message),
      failureMessage: null,
    };
    },
  );

  return {
    appVersion: APP_VERSION,
    generatedAt,
    projectName: project.name,
    axes: {
      xLabel: project.chart.x.label,
      xUnit: project.chart.x.unit,
      yLabel: project.chart.y.label,
      yUnit: project.chart.y.unit,
    },
    series: seriesSummaries,
  };
}

export function formatAnalysisSummaryTxt(summary: AnalysisSummaryJson): string {
  const lines: string[] = [
    `${APP_NAME} Analysis Summary (v${summary.appVersion})`,
    `Project: ${summary.projectName}`,
    `Generated: ${summary.generatedAt}`,
    `Axes: X="${summary.axes.xLabel}${summary.axes.xUnit ? ` (${summary.axes.xUnit})` : ''}", Y="${summary.axes.yLabel}${summary.axes.yUnit ? ` (${summary.axes.yUnit})` : ''}"`,
    '',
  ];

  for (const s of summary.series) {
    lines.push(`--- Series: ${s.seriesName} ---`);
    lines.push(`Method: ${s.method}`);
    lines.push(`Fit kind: ${s.fitKind} (${s.status})`);
    lines.push(`Points used: ${s.nUsed} | Excluded: ${s.nExcluded} | Replicate X: ${s.replicateXCount}`);
    const exclEntries = Object.entries(s.exclusionsByReason);
    if (exclEntries.length > 0) {
      lines.push(
        `Exclusion breakdown: ${exclEntries.map(([r, c]) => `${formatExclusionReason(r as never)}: ${c}`).join('; ')}`,
      );
    }
    if (s.fitRange) {
      lines.push(`Fit range: [${s.fitRange[0]}, ${s.fitRange[1]}]`);
    }
    if (s.equationDisplay) {
      lines.push(`Equation: ${s.equationDisplay}`);
    }
    if (s.centeredEquationDisplay && s.centeredEquationDisplay !== s.equationDisplay) {
      lines.push(`Centered form: ${s.centeredEquationDisplay}`);
    }
    for (const [name, coef] of Object.entries(s.coefficients)) {
      const unitStr = coef.unit ? ` ${coef.unit}` : '';
      const seStr =
        coef.standardError !== null ? ` (± ${formatSignificant(coef.standardError, 4)} SE)` : '';
      lines.push(`  ${name}: ${coef.display ?? 'unavailable'}${unitStr}${seStr}`);
    }
    if (s.r2 !== null) {
      lines.push(`R²: ${s.r2Display}`);
    } else if (s.r2Reason) {
      lines.push(`R²: ${s.r2Reason}`);
    }
    if (s.warnings.length > 0) {
      lines.push(`Warnings: ${s.warnings.join(' | ')}`);
    }
    if (s.failureMessage) {
      lines.push(`Fit message: ${s.failureMessage}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function sanitizeExportFilename(projectName: string, now = new Date()): string {
  const clean = projectName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  const base = clean || 'plotevia-chart';
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `${base}-${stamp}`;
}
