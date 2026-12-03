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

  if (!options.pointLimitExceeded) {
    for (const series of project.series) {
      if (!series.visible) continue;
      const val = validations.get(series.id);
      if (!val) continue;

      const xs: number[] = [];
      const ys: number[] = [];
      const customdata: Array<[string, string, number]> = [];
      const errPlus: Array<number | null> = [];
      const errMinus: Array<number | null> = [];
      let hasAnyErrorBar = false;

      for (const pt of val.points) {
        if (project.chart.x.scale === 'log' && pt.x <= 0) continue;
        if (project.chart.y.scale === 'log' && pt.y <= 0) continue;
        xs.push(pt.x);
        ys.push(pt.y);
        customdata.push([
          escapePlotlyHtml(String(pt.x)),
          escapePlotlyHtml(String(pt.y)),
          pt.sourceRow + 1,
        ]);

        if (series.errorBars.mode !== 'none') {
          if (pt.yErrPlus !== null || pt.yErrMinus !== null) {
            hasAnyErrorBar = true;
          }
          errPlus.push(pt.yErrPlus);
          errMinus.push(pt.yErrMinus);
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

      if (series.errorBars.mode !== 'none' && hasAnyErrorBar) {
        trace.error_y =
          series.errorBars.mode === 'symmetric'
            ? {
                type: 'data',
                array: errPlus,
                symmetric: true,
                visible: true,
                color: series.style.color,
                thickness: 1.5,
                width: 4,
              }
            : {
                type: 'data',
                array: errPlus,
                arrayminus: errMinus,
                symmetric: false,
                visible: true,
                color: series.style.color,
                thickness: 1.5,
                width: 4,
              };
      }

      data.push(trace);

      // Fit curve overlay
      const fit = fits.get(series.id);
      if (fit && fit.ok && series.fit.kind !== 'none' && series.fit.visible) {
        const sampled = sampleFitCurve(fit, project.chart.x.scale, project.chart.y.scale, 256);
        omittedLogFitCount += sampled.omittedNonPositiveCount;
        if (sampled.xs.length > 0) {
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

  const maxTitleChars = forExport && options.exportWidth ? Math.max(28, Math.floor(options.exportWidth / 15)) : 56;
  const wrappedTitle = wrapAndEscapeTitle(project.chart.title, maxTitleChars);

  const xRange = dataRangeToPlotlyRange(
    project.chart.x.min,
    project.chart.x.max,
    project.chart.x.scale,
  );
  const yRange = dataRangeToPlotlyRange(
    project.chart.y.min,
    project.chart.y.max,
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

  const titleSize = project.chart.theme === 'presentation' ? 20 : 18;
  const axisSize = project.chart.theme === 'presentation' ? 15 : 14;
  const topMargin = wrappedTitle.html ? 48 + wrappedTitle.lineCount * 24 : 36;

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
      l: 68,
      r: 28,
      t: topMargin,
      b: project.chart.legend ? 88 : 58,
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
