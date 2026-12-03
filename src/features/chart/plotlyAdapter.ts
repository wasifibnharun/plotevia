import type {
  PlotlyAnnotation,
  PlotlyConfig,
  PlotlyLayout,
  PlotlyTrace,
} from 'plotly.js-basic-dist-min';
import {
  formatCenteredQuadraticEquation,
  formatFitEquation,
  formatSignificant,
  sampleFitCurve,
  type FitResult,
} from '../../domain/numerics';
import type { ChartTheme, PlotLabProject } from '../../domain/project';
import type { SeriesValidationResult } from '../../domain/validation';

const SYSTEM_CHART_FONT = 'Arial, Helvetica, "Liberation Sans", sans-serif';

export interface ChartThemeTokens {
  paperBg: string;
  plotBg: string;
  textColor: string;
  gridColor: string;
  axisLineColor: string;
  legendBg: string;
  legendBorder: string;
  annotationBg: string;
  annotationBorder: string;
}

export function getChartThemeTokens(theme: ChartTheme, transparent = false): ChartThemeTokens {
  switch (theme) {
    case 'modern-dark':
      return {
        paperBg: transparent ? 'rgba(0,0,0,0)' : '#0F172A',
        plotBg: transparent ? 'rgba(0,0,0,0)' : '#111827',
        textColor: '#F8FAFC',
        gridColor: '#334155',
        axisLineColor: '#94A3B8',
        legendBg: transparent ? 'rgba(15,23,42,0.75)' : '#1E293B',
        legendBorder: '#475569',
        annotationBg: transparent ? 'rgba(15,23,42,0.85)' : 'rgba(30,41,59,0.94)',
        annotationBorder: '#475569',
      };
    case 'presentation':
      return {
        paperBg: transparent ? 'rgba(0,0,0,0)' : '#FFFFFF',
        plotBg: transparent ? 'rgba(0,0,0,0)' : '#F8FAFC',
        textColor: '#0F172A',
        gridColor: '#CBD5E1',
        axisLineColor: '#334155',
        legendBg: transparent ? 'rgba(255,255,255,0.85)' : '#FFFFFF',
        legendBorder: '#CBD5E1',
        annotationBg: transparent ? 'rgba(255,255,255,0.9)' : 'rgba(248,250,252,0.95)',
        annotationBorder: '#94A3B8',
      };
    case 'lab-paper':
    default:
      return {
        paperBg: transparent ? 'rgba(0,0,0,0)' : '#FFFFFF',
        plotBg: transparent ? 'rgba(0,0,0,0)' : '#FFFFFF',
        textColor: '#0F172A',
        gridColor: '#E2E8F0',
        axisLineColor: '#1E293B',
        legendBg: transparent ? 'rgba(255,255,255,0.85)' : '#FFFFFF',
        legendBorder: '#CBD5E1',
        annotationBg: transparent ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.96)',
        annotationBorder: '#CBD5E1',
      };
  }
}

export function escapePlotlyHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Escapes HTML entities first, then wraps long titles into <br>-separated lines
 * so Plotly SVG/PNG exports do not clip long titles.
 */
export function wrapAndEscapeTitle(rawTitle: string, maxCharsPerLine = 52): { html: string; lineCount: number } {
  const trimmed = rawTitle.trim();
  if (!trimmed) return { html: '', lineCount: 0 };

  const words = trimmed.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      if (word.length <= maxCharsPerLine) {
        current = word;
      } else {
        // Hard-wrap an unbroken token
        for (let i = 0; i < word.length; i += maxCharsPerLine) {
          const slice = word.slice(i, i + maxCharsPerLine);
          if (i + maxCharsPerLine < word.length) {
            lines.push(escapePlotlyHtml(slice));
          } else {
            current = slice;
          }
        }
      }
      continue;
    }

    if (current.length + 1 + word.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(escapePlotlyHtml(current));
      if (word.length <= maxCharsPerLine) {
        current = word;
      } else {
        current = '';
        for (let i = 0; i < word.length; i += maxCharsPerLine) {
          const slice = word.slice(i, i + maxCharsPerLine);
          if (i + maxCharsPerLine < word.length) {
            lines.push(escapePlotlyHtml(slice));
          } else {
            current = slice;
          }
        }
      }
    }
  }
  if (current) lines.push(escapePlotlyHtml(current));

  return { html: lines.join('<br>'), lineCount: lines.length };
}

export function formatAxisTitle(label: string, unit: string): string {
  const cleanLabel = label.trim();
  const cleanUnit = unit.trim();
  if (!cleanLabel && !cleanUnit) return '';
  if (!cleanUnit) return escapePlotlyHtml(cleanLabel);
  if (!cleanLabel) return escapePlotlyHtml(`(${cleanUnit})`);
  return `${escapePlotlyHtml(cleanLabel)} (${escapePlotlyHtml(cleanUnit)})`;
}

export function dataRangeToPlotlyRange(
  min: number | null,
  max: number | null,
  scale: 'linear' | 'log',
): [number, number] | undefined {
  if (min === null || max === null) return undefined;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) return undefined;
  if (scale === 'log') {
    if (min <= 0 || max <= 0) return undefined;
    return [Math.log10(min), Math.log10(max)];
  }
  return [min, max];
}

export function plotlyRangeToDataRange(
  range: [number, number],
  scale: 'linear' | 'log',
): [number, number] | null {
  const [r0, r1] = range;
  if (!Number.isFinite(r0) || !Number.isFinite(r1) || r0 >= r1) return null;
  if (scale === 'log') {
    const d0 = 10 ** r0;
    const d1 = 10 ** r1;
    if (!Number.isFinite(d0) || !Number.isFinite(d1) || d0 <= 0 || d1 <= 0 || d0 >= d1) {
      return null;
    }
    return [d0, d1];
  }
  return [r0, r1];
}

function estimateCharWidthPx(ch: string, fontSizePx: number): number {
  if (ch === ' ') return fontSizePx * 0.34;
  if ('WM'.includes(ch)) return fontSizePx * 1.02;
  if ('mw'.includes(ch)) return fontSizePx * 0.84;
  if (/[A-Z]/.test(ch)) return fontSizePx * 0.76;
  if (/[ilI.,:;!|()[\]]/.test(ch)) return fontSizePx * 0.34;
  return fontSizePx * 0.58;
}

/**
 * Width-aware title wrapper that escapes HTML entities and prevents horizontal SVG/PNG clipping
 * across all supported export widths (300–4000 px), including unbroken uppercase tokens like "WWWW...".
 */
export function wrapAndEscapeTitleToWidth(
  rawTitle: string,
  maxWidthPx: number,
  fontSizePx: number,
): { html: string; lineCount: number } {
  const trimmed = rawTitle.trim();
  if (!trimmed) return { html: '', lineCount: 0 };

  const safeBudget = Math.max(40, maxWidthPx);
  const words = trimmed.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  let currentWidth = 0;

  const measureText = (txt: string) => {
    let w = 0;
    for (const ch of txt) w += estimateCharWidthPx(ch, fontSizePx);
    return w;
  };

  const pushHardWrappedToken = (token: string) => {
    let chunk = '';
    let chunkW = 0;
    for (const ch of token) {
      const cw = estimateCharWidthPx(ch, fontSizePx);
      if (chunk && chunkW + cw > safeBudget) {
        lines.push(escapePlotlyHtml(chunk));
        chunk = ch;
        chunkW = cw;
      } else {
        chunk += ch;
        chunkW += cw;
      }
    }
    current = chunk;
    currentWidth = chunkW;
  };

  for (const word of words) {
    const wordWidth = measureText(word);
    if (!current) {
      if (wordWidth <= safeBudget) {
        current = word;
        currentWidth = wordWidth;
      } else {
        pushHardWrappedToken(word);
      }
      continue;
    }

    const spaceWidth = estimateCharWidthPx(' ', fontSizePx);
    if (currentWidth + spaceWidth + wordWidth <= safeBudget) {
      current = `${current} ${word}`;
      currentWidth += spaceWidth + wordWidth;
    } else {
      lines.push(escapePlotlyHtml(current));
      if (wordWidth <= safeBudget) {
        current = word;
        currentWidth = wordWidth;
      } else {
        pushHardWrappedToken(word);
      }
    }
  }
  if (current) lines.push(escapePlotlyHtml(current));

  return { html: lines.join('<br>'), lineCount: lines.length };
}

export function resolveAxisPlotlyRange(
  min: number | null,
  max: number | null,
  dataMin: number | null,
  dataMax: number | null,
  scale: 'linear' | 'log',
): [number, number] | undefined {
  if (min === null && max === null) return undefined;
  if (min !== null && max !== null) {
    return dataRangeToPlotlyRange(min, max, scale);
  }
  if (min !== null) {
    if (scale === 'log') {
      if (min <= 0) return undefined;
      const upper = dataMax !== null && dataMax > min ? dataMax * 1.15 : min * 10;
      return [Math.log10(min), Math.log10(upper)];
    }
    const pad = dataMax !== null && dataMax > min ? Math.max((dataMax - min) * 0.05, 1e-6 * Math.abs(min) || 1) : Math.max(Math.abs(min) * 0.2, 1);
    const upper = dataMax !== null && dataMax > min ? dataMax + pad : min + pad;
    return [min, upper];
  }
  // Only max is specified
  const boundMax = max!;
  if (scale === 'log') {
    if (boundMax <= 0) return undefined;
    const lower = dataMin !== null && dataMin > 0 && dataMin < boundMax ? dataMin * 0.85 : boundMax / 10;
    return [Math.log10(lower), Math.log10(boundMax)];
  }
  const pad = dataMin !== null && dataMin < boundMax ? Math.max((boundMax - dataMin) * 0.05, 1e-6 * Math.abs(boundMax) || 1) : Math.max(Math.abs(boundMax) * 0.2, 1);
  const lower = dataMin !== null && dataMin < boundMax ? dataMin - pad : boundMax - pad;
  return [lower, boundMax];
}

export interface BuildFigureOptions {
  forExport?: boolean;
  exportWidth?: number;
  exportHeight?: number;
  transparent?: boolean;
  pointLimitExceeded?: boolean;
}

export interface BuiltPlotlyFigure {
  data: PlotlyTrace[];
  layout: PlotlyLayout;
  config: PlotlyConfig;
  omittedLogFitCount: number;
}

export function buildPlotlyFigure(
  project: PlotLabProject,
  validations: Map<string, SeriesValidationResult>,
  fits: Map<string, FitResult>,
  options: BuildFigureOptions = {},
): BuiltPlotlyFigure {
  const forExport = options.forExport ?? false;
  const transparent = options.transparent ?? false;
  const tokens = getChartThemeTokens(project.chart.theme, transparent);
  const sig = project.settings.significantDigits;

  const data: PlotlyTrace[] = [];
  const equationLines: string[] = [];
  let omittedLogFitCount = 0;

  const xLabelEsc = escapePlotlyHtml(project.chart.x.label.trim() || 'X');
  const yLabelEsc = escapePlotlyHtml(project.chart.y.label.trim() || 'Y');
  let xDataMin: number | null = null;
  let xDataMax: number | null = null;
  let yDataMin: number | null = null;
  let yDataMax: number | null = null;
  const trackExtents = (xVal: number, yVal: number) => {
    if (Number.isFinite(xVal)) {
      if (xDataMin === null || xVal < xDataMin) xDataMin = xVal;
      if (xDataMax === null || xVal > xDataMax) xDataMax = xVal;
    }
    if (Number.isFinite(yVal)) {
      if (yDataMin === null || yVal < yDataMin) yDataMin = yVal;
      if (yDataMax === null || yVal > yDataMax) yDataMax = yVal;
    }
  };

  if (!options.pointLimitExceeded) {
    for (const series of project.series) {
      if (!series.visible) continue;
      const val = validations.get(series.id);
      if (!val) continue;

      const xs: number[] = [];
      const ys: number[] = [];
      const customdata: Array<[string, string, number]> = [];
      const errXs: number[] = [];
      const errYs: number[] = [];
      const errPlus: number[] = [];
      const errMinus: number[] = [];

      for (const pt of val.points) {
        if (project.chart.x.scale === 'log' && pt.x <= 0) continue;
        if (project.chart.y.scale === 'log' && pt.y <= 0) continue;
        xs.push(pt.x);
        ys.push(pt.y);
        trackExtents(pt.x, pt.y);
        customdata.push([
          escapePlotlyHtml(String(pt.x)),
          escapePlotlyHtml(String(pt.y)),
          pt.inputRowNumber,
        ]);

        if (series.errorBars.mode === 'symmetric' && pt.yErrPlus !== null) {
          errXs.push(pt.x);
          errYs.push(pt.y);
          errPlus.push(pt.yErrPlus);
          trackExtents(pt.x, pt.y + pt.yErrPlus);
          trackExtents(pt.x, pt.y - pt.yErrPlus);
        } else if (
          series.errorBars.mode === 'asymmetric' &&
          pt.yErrPlus !== null &&
          pt.yErrMinus !== null
        ) {
          errXs.push(pt.x);
          errYs.push(pt.y);
          errPlus.push(pt.yErrPlus);
          errMinus.push(pt.yErrMinus);
          trackExtents(pt.x, pt.y + pt.yErrPlus);
          trackExtents(pt.x, pt.y - pt.yErrMinus);
        }
      }

      const mode: PlotlyTrace['mode'] =
        series.style.showMarkers && series.style.showLine
          ? 'lines+markers'
          : series.style.showLine
            ? 'lines'
            : 'markers';

      const seriesNameEsc = escapePlotlyHtml(series.name);

      const trace: PlotlyTrace = {
        type: 'scatter',
        mode,
        name: seriesNameEsc,
        x: xs,
        y: ys,
        customdata,
        hovertemplate: forExport
          ? undefined
          : `<b>${seriesNameEsc}</b><br>${xLabelEsc}: %{customdata[0]}<br>${yLabelEsc}: %{customdata[1]}<br>Row: %{customdata[2]}<extra></extra>`,
        hoverinfo: forExport ? 'skip' : undefined,
        marker: {
          color: series.style.color,
          symbol: series.style.marker,
          size: series.style.markerSize,
        },
        line: {
          color: series.style.color,
          width: series.style.lineWidth,
        },
        showlegend: true,
      };

      const allHaveErrors = errXs.length > 0 && errXs.length === xs.length;
      const errorConfig =
        series.errorBars.mode === 'symmetric'
          ? {
              type: 'data' as const,
              array: errPlus,
              symmetric: true,
              visible: true,
              color: series.style.color,
              thickness: 1.5,
              width: 4,
            }
          : {
              type: 'data' as const,
              array: errPlus,
              arrayminus: errMinus,
              symmetric: false,
              visible: true,
              color: series.style.color,
              thickness: 1.5,
              width: 4,
            };

      if (series.errorBars.mode !== 'none' && allHaveErrors) {
        trace.error_y = errorConfig;
      }

      data.push(trace);

      // Attach companion error-bar-only trace if some points had omitted error bars so Plotly
      // never draws phantom caps or partial bars for null/invalid error entries (P1-4).
      if (series.errorBars.mode !== 'none' && errXs.length > 0 && !allHaveErrors) {
        data.push({
          type: 'scatter',
          mode: 'markers',
          name: `${seriesNameEsc} error bars`,
          x: errXs,
          y: errYs,
          hoverinfo: 'skip',
          marker: {
            color: 'rgba(0,0,0,0)',
            size: 1,
          },
          error_y: errorConfig,
          showlegend: false,
        });
      }

      // Fit curve overlay
      const fit = fits.get(series.id);
      if (fit && fit.ok && series.fit.kind !== 'none' && series.fit.visible) {
        const sampled = sampleFitCurve(fit, project.chart.x.scale, project.chart.y.scale, 256);
        omittedLogFitCount += sampled.omittedNonPositiveCount;
        if (sampled.xs.length > 0) {
          for (let k = 0; k < sampled.xs.length; k++) {
            trackExtents(sampled.xs[k]!, sampled.ys[k]!);
          }
          const fitKindLabel = fit.kind === 'linear' ? 'Linear fit' : 'Quadratic fit';
          data.push({
            type: 'scatter',
            mode: 'lines',
            name: `${seriesNameEsc} (${fitKindLabel})`,
            x: sampled.xs,
            y: sampled.ys,
            hoverinfo: 'skip',
            line: {
              color: series.style.color,
              width: Math.max(1.5, series.style.lineWidth),
              dash: 'dash',
            },
            showlegend: true,
          });
        }

        if (series.fit.showEquationOnChart) {
          const useCentered =
            fit.kind === 'quadratic' &&
            fit.warnings.some((w) => w.code === 'raw-coefficient-sensitivity');
          const eqStr = useCentered
            ? formatCenteredQuadraticEquation(fit, sig)
            : formatFitEquation(fit, sig);
          const r2Str = fit.r2 === null ? 'R² = undefined (constant Y)' : `R² = ${formatSignificant(fit.r2, sig)}`;
          const singleLine = `${seriesNameEsc}: ${escapePlotlyHtml(eqStr)}, ${escapePlotlyHtml(r2Str)}`;
          if (!forExport && singleLine.length > 42) {
            equationLines.push(
              `${seriesNameEsc}:<br>${escapePlotlyHtml(eqStr)}<br>${escapePlotlyHtml(r2Str)}`,
            );
          } else {
            equationLines.push(singleLine);
          }
        }
      }
    }
  }

  let titleSize = project.chart.theme === 'presentation' ? 20 : 18;
  if (forExport && options.exportWidth) {
    if (options.exportWidth <= 360) titleSize = 11;
    else if (options.exportWidth <= 520) titleSize = 14;
    else if (options.exportWidth <= 720) titleSize = 16;
  }

  const availableTitleWidth =
    forExport && options.exportWidth ? Math.max(180, options.exportWidth - 36) : 560;
  const wrappedTitle = wrapAndEscapeTitleToWidth(project.chart.title, availableTitleWidth, titleSize);

  const xRange = resolveAxisPlotlyRange(
    project.chart.x.min,
    project.chart.x.max,
    xDataMin,
    xDataMax,
    project.chart.x.scale,
  );
  const yRange = resolveAxisPlotlyRange(
    project.chart.y.min,
    project.chart.y.max,
    yDataMin,
    yDataMax,
    project.chart.y.scale,
  );

  const annotations: PlotlyAnnotation[] =
    equationLines.length > 0
      ? [
          {
            xref: 'paper',
            yref: 'paper',
            x: 0.02,
            y: 0.98,
            xanchor: 'left',
            yanchor: 'top',
            align: 'left',
            text: equationLines.join('<br>'),
            showarrow: false,
            bgcolor: tokens.annotationBg,
            bordercolor: tokens.annotationBorder,
            borderwidth: 1,
            borderpad: 6,
            font: {
              family: SYSTEM_CHART_FONT,
              size: project.chart.theme === 'presentation' ? 13 : 12,
              color: tokens.textColor,
            },
          },
        ]
      : [];

  const isCompactExport = forExport && (options.exportWidth ?? 900) <= 380;
  const axisSize = isCompactExport ? 11 : project.chart.theme === 'presentation' ? 15 : 14;
  const lineHeight = titleSize + 5;
  const topMargin = wrappedTitle.html ? Math.max(40, 26 + wrappedTitle.lineCount * lineHeight) : 36;

  const layout: PlotlyLayout = {
    title: wrappedTitle.html
      ? {
          text: wrappedTitle.html,
          font: {
            family: SYSTEM_CHART_FONT,
            size: titleSize,
            color: tokens.textColor,
          },
          x: 0.5,
          xanchor: 'center',
        }
      : undefined,
    paper_bgcolor: tokens.paperBg,
    plot_bgcolor: tokens.plotBg,
    font: {
      family: SYSTEM_CHART_FONT,
      size: 13,
      color: tokens.textColor,
    },
    xaxis: {
      title: {
        text: formatAxisTitle(project.chart.x.label, project.chart.x.unit),
        font: { family: SYSTEM_CHART_FONT, size: axisSize, color: tokens.textColor },
        standoff: 10,
      },
      type: project.chart.x.scale,
      range: xRange,
      autorange: xRange === undefined,
      showgrid: project.chart.grid,
      gridcolor: tokens.gridColor,
      zerolinecolor: tokens.gridColor,
      linecolor: tokens.axisLineColor,
      tickfont: { family: SYSTEM_CHART_FONT, size: 12, color: tokens.textColor },
      automargin: true,
    },
    yaxis: {
      title: {
        text: formatAxisTitle(project.chart.y.label, project.chart.y.unit),
        font: { family: SYSTEM_CHART_FONT, size: axisSize, color: tokens.textColor },
        standoff: 10,
      },
      type: project.chart.y.scale,
      range: yRange,
      autorange: yRange === undefined,
      showgrid: project.chart.grid,
      gridcolor: tokens.gridColor,
      zerolinecolor: tokens.gridColor,
      linecolor: tokens.axisLineColor,
      tickfont: { family: SYSTEM_CHART_FONT, size: 12, color: tokens.textColor },
      automargin: true,
    },
    showlegend: project.chart.legend,
    legend: {
      orientation: 'h',
      x: 0,
      y: -0.18,
      xanchor: 'left',
      yanchor: 'top',
      bgcolor: tokens.legendBg,
      bordercolor: tokens.legendBorder,
      borderwidth: 1,
      font: { family: SYSTEM_CHART_FONT, size: 12, color: tokens.textColor },
    },
    annotations,
    margin: {
      l: isCompactExport ? 48 : 68,
      r: isCompactExport ? 16 : 28,
      t: topMargin,
      b: project.chart.legend ? (isCompactExport ? 64 : 88) : isCompactExport ? 44 : 58,
      pad: 4,
    },
    autosize: !forExport,
    width: forExport ? options.exportWidth : undefined,
    height: forExport ? options.exportHeight : undefined,
    hovermode: forExport ? false : 'closest',
  };

  const config: PlotlyConfig = {
    displayModeBar: false,
    displaylogo: false,
    showLink: false,
    showSendToCloud: false,
    showEditInChartStudio: false,
    responsive: !forExport,
    staticPlot: forExport,
  };

  return { data, layout, config, omittedLogFitCount };
}
