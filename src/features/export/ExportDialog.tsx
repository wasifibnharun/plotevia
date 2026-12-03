import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, FileSpreadsheet, FileText, Image as ImageIcon, X } from 'lucide-react';
import { usePlotLabStore } from '../../app/store';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import {
  buildAnalysisSummaryJson,
  exportLongFormatCsv,
  formatAnalysisSummaryTxt,
  sanitizeExportFilename,
} from '../../domain/csv';
import {
  MAX_EXPORT_PNG_DIM,
  MAX_EXPORT_PNG_PIXELS,
  MAX_EXPORT_SVG_DIM,
  MIN_EXPORT_DIM,
} from '../../domain/limits';
import type { ExportPreset } from '../../domain/project';
import { buildPlotlyFigure } from '../chart/plotlyAdapter';
import { loadPlotly } from '../chart/loadPlotly';
import { PlotlyChart } from '../chart/PlotlyChart';
import { useMediaQuery } from '../../hooks/useMediaQuery';

const PRESETS: Record<Exclude<ExportPreset, 'custom'>, { label: string; width: number; height: number }> = {
  report: { label: 'Report (900×600)', width: 900, height: 600 },
  slide: { label: 'Slide (1280×720)', width: 1280, height: 720 },
  square: { label: 'Square (800×800)', width: 800, height: 800 },
};

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportDialog() {
  const project = usePlotLabStore((s) => s.project);
  const derived = usePlotLabStore((s) => s.derived);
  const commitProjectChange = usePlotLabStore((s) => s.commitProjectChange);
  const setModal = usePlotLabStore((s) => s.setModal);
  const showToast = usePlotLabStore((s) => s.showToast);

  const [includeExcludedCsv, setIncludeExcludedCsv] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const isWide = useMediaQuery('(min-width: 640px)');

  useDialogFocus(dialogRef, closeBtnRef);

  const exp = project.export;
  const clampedWidth = Math.min(MAX_EXPORT_SVG_DIM, Math.max(MIN_EXPORT_DIM, exp.width));
  const clampedHeight = Math.min(MAX_EXPORT_SVG_DIM, Math.max(MIN_EXPORT_DIM, exp.height));

  const physicalW = clampedWidth * exp.scale;
  const physicalH = clampedHeight * exp.scale;
  const totalPixels = physicalW * physicalH;
  const pointLimitExceeded = derived.pointLimit.exceedsLimit;
  const pngTooLarge =
    physicalW > MAX_EXPORT_PNG_DIM ||
    physicalH > MAX_EXPORT_PNG_DIM ||
    totalPixels > MAX_EXPORT_PNG_PIXELS;

  const previewFig = useMemo(
    () =>
      buildPlotlyFigure(project, derived.validations, derived.fits, {
        forExport: true,
        exportWidth: clampedWidth,
        exportHeight: clampedHeight,
        transparent: exp.transparent,
        pointLimitExceeded: derived.pointLimit.exceedsLimit,
      }),
    [project, derived, clampedWidth, clampedHeight, exp.transparent],
  );

  const updateExport = (patch: Partial<typeof exp>) => {
    commitProjectChange((prev) => ({
      ...prev,
      export: { ...prev.export, ...patch },
    }));
  };

  const handlePreset = (preset: ExportPreset) => {
    if (preset === 'custom') {
      updateExport({ preset: 'custom' });
    } else {
      updateExport({
        preset,
        width: PRESETS[preset].width,
        height: PRESETS[preset].height,
      });
    }
  };

  const handleDownloadSvg = async () => {
    if (pointLimitExceeded) return;
    setBusy('svg');
    try {
      const Plotly = await loadPlotly();
      const dataUrl = await Plotly.toImage(
        { data: previewFig.data, layout: previewFig.layout, config: previewFig.config },
        { format: 'svg', width: clampedWidth, height: clampedHeight },
      );
      const commaIdx = dataUrl.indexOf(',');
      const rawBody = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const svgText = dataUrl.includes(';base64,') ? atob(rawBody) : decodeURIComponent(rawBody);
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const fname = `${sanitizeExportFilename(project.name)}.svg`;
      triggerDownload(blob, fname);
      showToast('success', `Exported ${fname}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'SVG export failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadPng = async () => {
    if (pngTooLarge || pointLimitExceeded) return;
    setBusy('png');
    try {
      const Plotly = await loadPlotly();
      const dataUrl = await Plotly.toImage(
        { data: previewFig.data, layout: previewFig.layout, config: previewFig.config },
        { format: 'png', width: clampedWidth, height: clampedHeight, scale: exp.scale },
      );
      const commaIdx = dataUrl.indexOf(',');
      const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const binStr = atob(b64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'image/png' });
      const fname = `${sanitizeExportFilename(project.name)}.png`;
      triggerDownload(blob, fname);
      showToast('success', `Exported ${fname} (${physicalW}×${physicalH} px)`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'PNG export failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadCsv = () => {
    const csv = exportLongFormatCsv(project, derived.validations, includeExcludedCsv);
    const fname = `${sanitizeExportFilename(project.name)}.csv`;
    triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), fname);
    showToast('success', `Exported ${fname}`);
  };

  const handleDownloadSummary = (format: 'json' | 'txt') => {
    const summary = buildAnalysisSummaryJson(project, derived.validations, derived.fits);
    const fname = `${sanitizeExportFilename(project.name)}-summary.${format}`;
    if (format === 'json') {
      triggerDownload(new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' }), fname);
    } else {
      triggerDownload(new Blob([formatAnalysisSummaryTxt(summary)], { type: 'text/plain;charset=utf-8' }), fname);
    }
    showToast('success', `Exported ${fname}`);
  };

  const previewScale = Math.min(1, (isWide ? 520 : 280) / clampedWidth, 340 / clampedHeight);

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h2 id="export-dialog-title" className="text-base font-semibold">
              Export Figure &amp; Data
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Preview uses exact export dimensions and chart preset ({project.chart.theme.replace('-', ' ')}).
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close export dialog"
            onClick={() => setModal(null)}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:border-[var(--accent)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-[300px_1fr]">
          {/* Controls */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="export-preset-select" className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Size Preset
              </label>
              <select
                id="export-preset-select"
                value={exp.preset}
                onChange={(e) => handlePreset(e.target.value as ExportPreset)}
                className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm"
              >
                <option value="report">{PRESETS.report.label}</option>
                <option value="slide">{PRESETS.slide.label}</option>
                <option value="square">{PRESETS.square.label}</option>
                <option value="custom">Custom (300–4000 px)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="export-width" className="block text-xs text-[var(--text-muted)]">
                  Width (px)
                </label>
                <input
                  id="export-width"
                  type="number"
                  min={MIN_EXPORT_DIM}
                  max={MAX_EXPORT_SVG_DIM}
                  value={exp.width}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      updateExport({
                        preset: 'custom',
                        width: Math.min(MAX_EXPORT_SVG_DIM, Math.max(MIN_EXPORT_DIM, Math.round(v))),
                      });
                    }
                  }}
                  className="font-mono-tabular mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="export-height" className="block text-xs text-[var(--text-muted)]">
                  Height (px)
                </label>
                <input
                  id="export-height"
                  type="number"
                  min={MIN_EXPORT_DIM}
                  max={MAX_EXPORT_SVG_DIM}
                  value={exp.height}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      updateExport({
                        preset: 'custom',
                        height: Math.min(MAX_EXPORT_SVG_DIM, Math.max(MIN_EXPORT_DIM, Math.round(v))),
                      });
                    }
                  }}
                  className="font-mono-tabular mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                PNG Resolution Scale
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 2, 3] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    aria-pressed={exp.scale === sc}
                    onClick={() => updateExport({ scale: sc })}
                    className={`min-h-[38px] rounded-lg border text-xs font-semibold ${
                      exp.scale === sc
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]'
                    }`}
                  >
                    {sc}×
                  </button>
                ))}
              </div>
              <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                PNG output: {physicalW} × {physicalH} px ({(totalPixels / 1_000_000).toFixed(2)} MP)
              </p>
            </div>

            {pngTooLarge && (
              <div
                role="alert"
                data-testid="png-limit-error"
                className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-[var(--bg-surface-2)] p-2.5 text-xs text-[var(--status-error)]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Output ({physicalW}×{physicalH}, {(totalPixels / 1_000_000).toFixed(1)} MP) exceeds the 8192 px/side or 24 MP PNG cap. Lower PNG scale or export SVG.
                </span>
              </div>
            )}

            <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs font-medium">
              <span>Transparent background</span>
              <input
                type="checkbox"
                checked={exp.transparent}
                onChange={(e) => updateExport({ transparent: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>

            {exp.transparent && project.chart.theme === 'modern-dark' && (
              <p className="text-xs text-[var(--status-warning)]">
                Warning: Modern Dark preset uses light text, which may become illegible on light pages if exported transparent.
              </p>
            )}

            {pointLimitExceeded && (
              <div
                role="alert"
                data-testid="export-point-limit-error"
                className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-[var(--bg-surface-2)] p-2.5 text-xs text-[var(--status-error)]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Plotted points ({derived.pointLimit.totalUsedPoints.toLocaleString()}) exceed the {derived.pointLimit.limit.toLocaleString()}-point limit. SVG/PNG figure export is disabled until a series is hidden or subsetted.
                </span>
              </div>
            )}

            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="export-svg-btn"
                  disabled={busy !== null || pointLimitExceeded}
                  onClick={handleDownloadSvg}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download SVG
                </button>
                <button
                  type="button"
                  data-testid="export-png-btn"
                  disabled={busy !== null || pngTooLarge || pointLimitExceeded}
                  onClick={handleDownloadPng}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent)] disabled:opacity-50"
                >
                  <ImageIcon className="h-4 w-4" aria-hidden="true" />
                  Download PNG
                </button>
              </div>

              <label className="flex min-h-[32px] cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
                <input
                  type="checkbox"
                  checked={includeExcludedCsv}
                  onChange={(e) => setIncludeExcludedCsv(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                Include excluded rows in CSV
              </label>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid="export-csv-btn"
                  onClick={handleDownloadCsv}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2 text-xs font-medium hover:border-[var(--accent)]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  data-testid="export-json-summary-btn"
                  onClick={() => handleDownloadSummary('json')}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2 text-xs font-medium hover:border-[var(--accent)]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  JSON
                </button>
                <button
                  type="button"
                  data-testid="export-txt-summary-btn"
                  onClick={() => handleDownloadSummary('txt')}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2 text-xs font-medium hover:border-[var(--accent)]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  TXT
                </button>
              </div>
            </div>
          </div>

          {/* Dedicated Export Preview */}
          <div
            tabIndex={0}
            role="region"
            aria-label="Live export preview"
            className="flex flex-col items-center justify-center overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4"
          >
            <div className="mb-2 text-xs text-[var(--text-muted)]">
              Live Export Preview ({clampedWidth} × {clampedHeight} CSS px)
            </div>
            <div
              data-testid="export-preview-frame"
              className="overflow-hidden rounded border border-[var(--border-subtle)] shadow-sm"
              style={{
                width: Math.round(clampedWidth * previewScale),
                height: Math.round(clampedHeight * previewScale),
              }}
            >
              <div
                style={{
                  width: clampedWidth,
                  height: clampedHeight,
                  transform: `scale(${previewScale})`,
                  transformOrigin: 'top left',
                }}
              >
                {pointLimitExceeded ? (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[var(--bg-surface)] p-4 text-center text-xs text-[var(--text-muted)]">
                    Figure preview disabled above {derived.pointLimit.limit.toLocaleString()} plotted points.
                  </div>
                ) : (
                  <PlotlyChart
                    data={previewFig.data}
                    layout={previewFig.layout}
                    config={previewFig.config}
                    xScale={project.chart.x.scale}
                    yScale={project.chart.y.scale}
                    testId="export-preview-chart"
                    className="h-full w-full"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
