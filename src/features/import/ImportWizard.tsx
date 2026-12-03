import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { usePlotLabStore } from '../../app/store';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { APP_IDENTIFIER, APP_VERSION, SCHEMA_VERSION } from '../../config/brand';
import {
  LAB_PAPER_PALETTE,
  MODERN_DARK_PALETTE,
  PRESENTATION_PALETTE,
  SERIES_MARKERS,
} from '../../domain/examples';
import {
  MAX_HEADER_PREVIEW_ROWS,
  MAX_NAME_CHARS,
  MAX_SERIES,
  MAX_TABLES,
  MAX_TITLE_CHARS,
} from '../../domain/limits';
import {
  detectDefaultHeaderRow,
  disambiguateHeaders,
  formatExclusionReason,
  type DecimalSeparator,
} from '../../domain/parsing';
import {
  PlotLabProjectSchema,
  serializeProject,
  type Cell,
  type DataTable,
  type ErrorBarsConfig,
  type PlotLabProject,
  type SeriesConfig,
} from '../../domain/project';
import { validateSeriesData } from '../../domain/validation';
import {
  parseImportedFile,
  parsePastedText,
  parseXlsxSheet,
  type ImportParseOutput,
} from './importService';

type WizardMode = 'paste' | 'file';

export function ImportWizard() {
  const project = usePlotLabStore((s) => s.project);
  const replaceWorkspaceSafely = usePlotLabStore((s) => s.replaceWorkspaceSafely);
  const addImportedTableAndSeries = usePlotLabStore((s) => s.addImportedTableAndSeries);
  const setModal = usePlotLabStore((s) => s.setModal);
  const showToast = usePlotLabStore((s) => s.showToast);

  const [sourceMode, setSourceMode] = useState<WizardMode>('file');
  const [pasteText, setPasteText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ImportParseOutput | null>(null);

  const [sheetIdx, setSheetIdx] = useState(0);
  const [headerRowChoice, setHeaderRowChoice] = useState<number | 'none'>('none');
  const [decimalSeparator, setDecimalSeparator] = useState<DecimalSeparator>('.');
  const [xColumn, setXColumn] = useState(0);
  const [yColumn, setYColumn] = useState(1);
  const [errMode, setErrMode] = useState<'none' | 'symmetric' | 'asymmetric'>('none');
  const [errCol, setErrCol] = useState(2);
  const [errMinusCol, setErrMinusCol] = useState(2);
  const [seriesName, setSeriesName] = useState('');
  const [importTarget, setImportTarget] = useState<'replace' | 'add'>('replace');

  const abortRef = useRef<AbortController | null>(null);
  const xlsxFileRef = useRef<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogFocus(dialogRef, closeBtnRef);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const activeSheet = parsed?.sheets[sheetIdx] ?? null;

  const initializeMappingFromSheet = (output: ImportParseOutput, nextSheetIdx: number) => {
    const sheet = output.sheets[nextSheetIdx];
    if (!sheet) return;
    const decSep: DecimalSeparator = '.';
    const defHeader = detectDefaultHeaderRow(sheet.rows, decSep);
    const colCount = sheet.rows[0]?.length ?? 1;
    setSheetIdx(nextSheetIdx);
    setHeaderRowChoice(defHeader === null ? 'none' : defHeader);
    setDecimalSeparator(decSep);
    setXColumn(0);
    setYColumn(colCount > 1 ? 1 : 0);
    setErrMode('none');
    setErrCol(colCount > 2 ? 2 : 0);
    setErrMinusCol(colCount > 3 ? 3 : colCount > 2 ? 2 : 0);
    setSeriesName(output.fileName ? output.fileName.replace(/\.[^.]+$/, '') : sheet.name);
  };

  const handleParsePaste = async () => {
    setErrorMsg(null);
    xlsxFileRef.current = null;
    setParsing(true);
    try {
      const res = await parsePastedText(pasteText);
      setParsed(res);
      initializeMappingFromSheet(res, 0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse pasted text.');
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setParsing(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await parseImportedFile(file, controller.signal);
      if (abortRef.current !== controller) return;
      xlsxFileRef.current = res.kind === 'xlsx' ? file : null;
      setParsed(res);
      initializeMappingFromSheet(res, 0);
    } catch (err) {
      if (abortRef.current !== controller) return;
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import file.');
    } finally {
      if (abortRef.current === controller) {
        setParsing(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    }
  };

  const handleSheetChange = async (nextIdx: number) => {
    if (!parsed) return;
    if (parsed.sheets[nextIdx]) {
      initializeMappingFromSheet(parsed, nextIdx);
      return;
    }
    const file = xlsxFileRef.current;
    if (!file) return;
    setErrorMsg(null);
    setParsing(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const { sheet } = await parseXlsxSheet(file, nextIdx, controller.signal);
      if (abortRef.current !== controller) return;
      const nextSheets = [...parsed.sheets];
      nextSheets[nextIdx] = sheet;
      const nextParsed: ImportParseOutput = { ...parsed, sheets: nextSheets };
      setParsed(nextParsed);
      initializeMappingFromSheet(nextParsed, nextIdx);
    } catch (err) {
      if (abortRef.current !== controller) return;
      setErrorMsg(err instanceof Error ? err.message : 'Failed to read selected worksheet.');
    } finally {
      if (abortRef.current === controller) {
        setParsing(false);
      }
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setModal(null);
  };

  const canAddSeries =
    project.tables.length < MAX_TABLES && project.series.length < MAX_SERIES;

  // Derived headers & data rows for preview/validation
  const { headers, dataRows, ignoredAboveCount } = useMemo(() => {
    if (!activeSheet) {
      return { headers: [] as string[], dataRows: [] as Cell[][], ignoredAboveCount: 0 };
    }
    const rawRows = activeSheet.rows;
    const colCount = rawRows[0]?.length ?? 1;
    if (headerRowChoice === 'none') {
      const hdrs = Array.from({ length: colCount }, (_, i) => `Column ${i + 1}`);
      return { headers: hdrs, dataRows: rawRows, ignoredAboveCount: 0 };
    }
    const hRow = rawRows[headerRowChoice] ?? [];
    const rawHdrs = Array.from({ length: colCount }, (_, i) =>
      hRow[i] === null || hRow[i] === undefined ? '' : String(hRow[i]),
    );
    const hdrs = disambiguateHeaders(rawHdrs);
    const rowsAfter = rawRows.slice(headerRowChoice + 1);
    return {
      headers: hdrs,
      dataRows: rowsAfter,
      ignoredAboveCount: headerRowChoice,
    };
  }, [activeSheet, headerRowChoice]);

  const decimalCommaAllowed = !parsed || parsed.delimiter !== ',';

  const previewTableAndSeries = useMemo(() => {
    if (!parsed || !activeSheet || headers.length === 0) return null;
    const rawTblId = `tbl-${Date.now()}`;
    const existingTblIds = new Set(project.tables.map((t) => t.id));
    let tblId = rawTblId;
    let tblSuffix = 2;
    while (existingTblIds.has(tblId)) {
      tblId = `${rawTblId}-${tblSuffix++}`;
    }

    const errBars: ErrorBarsConfig =
      errMode === 'symmetric'
        ? { mode: 'symmetric', column: Math.min(errCol, headers.length - 1) }
        : errMode === 'asymmetric'
          ? {
              mode: 'asymmetric',
              plusColumn: Math.min(errCol, headers.length - 1),
              minusColumn: Math.min(errMinusCol, headers.length - 1),
            }
          : { mode: 'none' };

    const rawTableName = parsed.fileName
      ? parsed.kind === 'xlsx'
        ? `${parsed.fileName} (${activeSheet.name})`
        : parsed.fileName
      : 'Pasted data';
    const clampedTableName = (rawTableName.trim() || 'Imported dataset').slice(0, MAX_NAME_CHARS);

    const firstDataRowNumber = headerRowChoice === 'none' ? 1 : headerRowChoice + 2;
    const rowNumbers = dataRows.map((_, i) => firstDataRowNumber + i);

    const table: DataTable = {
      id: tblId,
      name: clampedTableName,
      headers,
      rows: dataRows,
      rowNumbers,
      source: {
        kind: parsed.kind,
        fileName: parsed.fileName ? parsed.fileName.slice(0, 500) : null,
        sheetName: parsed.kind === 'xlsx' ? activeSheet.name.slice(0, 200) : null,
        headerRowIndex: headerRowChoice === 'none' ? null : headerRowChoice,
        decimalSeparator,
        encoding: parsed.encoding ? parsed.encoding.slice(0, 64) : null,
      },
    };

    const nextIdx = importTarget === 'add' ? project.series.length : 0;
    const palette =
      project.chart.theme === 'modern-dark'
        ? MODERN_DARK_PALETTE
        : project.chart.theme === 'presentation'
          ? PRESENTATION_PALETTE
          : LAB_PAPER_PALETTE;

    const rawSerId = `ser-${Date.now()}-${nextIdx + 1}`;
    const existingSerIds = new Set(project.series.map((s) => s.id));
    let serId = rawSerId;
    let serSuffix = 2;
    while (existingSerIds.has(serId)) {
      serId = `${rawSerId}-${serSuffix++}`;
    }

    const clampedSeriesName = (seriesName.trim() || headers[yColumn] || `Series ${nextIdx + 1}`).slice(
      0,
      MAX_NAME_CHARS,
    );

    const series: SeriesConfig = {
      id: serId,
      name: clampedSeriesName,
      tableId: tblId,
      xColumn: Math.min(xColumn, headers.length - 1),
      yColumn: Math.min(yColumn, headers.length - 1),
      errorBars: errBars,
      visible: true,
      style: {
        color: palette[nextIdx % palette.length]!,
        marker: SERIES_MARKERS[nextIdx % SERIES_MARKERS.length]!,
        markerSize: 8,
        showMarkers: true,
        showLine: false,
        lineWidth: 2,
      },
      fit: { kind: 'none', visible: true, showEquationOnChart: false },
    };

    const validation = validateSeriesData(series, table);
    return { table, series, validation };
  }, [
    parsed,
    activeSheet,
    headers,
    dataRows,
    headerRowChoice,
    decimalSeparator,
    xColumn,
    yColumn,
    errMode,
    errCol,
    errMinusCol,
    seriesName,
    importTarget,
    project.tables,
    project.series,
    project.chart.theme,
  ]);

  const handleCommit = async () => {
    if (!previewTableAndSeries) return;
    const { table, series } = previewTableAndSeries;
    const now = new Date().toISOString();

    if (importTarget === 'add' && canAddSeries) {
      const candidateAdd: PlotLabProject = {
        ...project,
        updatedAt: now,
        tables: [...project.tables, table],
        series: [...project.series, series],
      };
      const check = PlotLabProjectSchema.safeParse(candidateAdd);
      if (!check.success) {
        setErrorMsg(check.error.issues[0]?.message ?? 'Imported dataset violates project schema limits.');
        return;
      }
      try {
        serializeProject(check.data);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Project exceeds save size limit.');
        return;
      }
      addImportedTableAndSeries(table, series);
      setModal(null);
      showToast('success', `Added series "${series.name}" (${previewTableAndSeries.validation.points.length} valid points).`);
      return;
    }

    const xLabel = (headers[series.xColumn] ?? 'X').slice(0, MAX_NAME_CHARS);
    const yLabel = (headers[series.yColumn] ?? 'Y').slice(0, MAX_NAME_CHARS);
    const candidateReplace: PlotLabProject = {
      schemaVersion: SCHEMA_VERSION,
      app: APP_IDENTIFIER,
      appVersion: APP_VERSION,
      id: `proj-${Date.now()}`,
      name: (table.name.replace(/\.[^.]+$/, '') || 'Imported dataset').slice(0, MAX_NAME_CHARS),
      createdAt: now,
      updatedAt: now,
      settings: { significantDigits: project.settings.significantDigits },
      tables: [table],
      series: [series],
      chart: {
        title: `${yLabel} vs ${xLabel}`.slice(0, MAX_TITLE_CHARS),
        x: { label: xLabel, unit: '', scale: 'linear', min: null, max: null },
        y: { label: yLabel, unit: '', scale: 'linear', min: null, max: null },
        theme: project.chart.theme,
        legend: true,
        grid: true,
      },
      export: project.export,
    };

    const check = PlotLabProjectSchema.safeParse(candidateReplace);
    if (!check.success) {
      setErrorMsg(check.error.issues[0]?.message ?? 'Imported dataset violates project schema limits.');
      return;
    }
    try {
      serializeProject(check.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Project exceeds save size limit.');
      return;
    }

    await replaceWorkspaceSafely(`Imported "${table.name}"`, (): PlotLabProject => check.data);
  };

  const candidateHeaderRows = activeSheet
    ? activeSheet.rows.slice(0, MAX_HEADER_PREVIEW_ROWS)
    : [];

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h2 id="import-dialog-title" className="text-base font-semibold">
              Guided Data Import
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Paste from Excel/Sheets or open CSV, TSV, or XLSX locally in your browser.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close import dialog"
            onClick={handleCancel}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:border-[var(--accent)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4">
          {/* Source Switcher */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="import-mode-file"
              onClick={() => setSourceMode('file')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                sourceMode === 'file'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]'
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              CSV / TSV / XLSX File
            </button>
            <button
              type="button"
              data-testid="import-mode-paste"
              onClick={() => setSourceMode('paste')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                sourceMode === 'paste'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]'
              }`}
            >
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              Paste Tabular Text
            </button>
          </div>

          {sourceMode === 'file' ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-4">
              <label htmlFor="import-file-input" className="block text-xs font-semibold text-[var(--text-primary)]">
                Choose CSV, TSV, or XLSX file (CSV/XLSX ≤ 10 MB; legacy .xls is not supported)
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <input
                  ref={fileInputRef}
                  id="import-file-input"
                  data-testid="import-file-input"
                  type="file"
                  accept=".csv,.tsv,.txt,.xlsx,.xls"
                  onChange={(e) => void handleFileChange(e.target.files?.[0])}
                  className="text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[var(--accent)] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[var(--accent-fg)]"
                />
                {parsing && (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="rounded-lg border border-red-500/40 px-2.5 py-1.5 text-xs text-[var(--status-error)]"
                  >
                    Cancel parse
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-4">
              <label htmlFor="import-paste-textarea" className="block text-xs font-semibold">
                Paste cells from Excel, Google Sheets, or CSV/TSV text (≤ 5 MB)
              </label>
              <p className="text-[11px] text-[var(--text-muted)]">
                Note: Pasting from a spreadsheet transfers displayed (possibly rounded) values. Import the .xlsx file directly to preserve full binary precision.
              </p>
              <textarea
                id="import-paste-textarea"
                data-testid="import-paste-textarea"
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={'X (s)\tY (m)\n0\t1.0\n1\t3.0\n2\t5.0'}
                className="font-mono-tabular w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs"
              />
              <button
                type="button"
                data-testid="parse-paste-btn"
                disabled={parsing}
                onClick={() => void handleParsePaste()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Preview pasted data
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              data-testid="import-error-alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-[var(--bg-surface-2)] p-3 text-xs text-[var(--status-error)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg} Active workspace was not modified.</span>
            </div>
          )}

          {parsed && activeSheet && previewTableAndSeries && (
            <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
              {parsed.encodingWarning && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[var(--bg-surface-2)] px-3 py-2 text-xs text-[var(--status-warning)]">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Input was not valid UTF-8 and was decoded as Windows-1252.</span>
                </div>
              )}

              {/* Sheet + Header + Decimal Separator */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {parsed.kind === 'xlsx' && (
                  <div>
                    <label htmlFor="import-sheet-select" className="block text-xs font-semibold text-[var(--text-muted)]">
                      Workbook Sheet
                    </label>
                    <select
                      id="import-sheet-select"
                      data-testid="import-sheet-select"
                      value={sheetIdx}
                      onChange={(e) => void handleSheetChange(Number(e.target.value))}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs"
                    >
                      {parsed.sheetNames.map((name, i) => (
                        <option key={i} value={i}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="import-header-select" className="block text-xs font-semibold text-[var(--text-muted)]">
                    Header Row
                  </label>
                  <select
                    id="import-header-select"
                    data-testid="import-header-select"
                    value={headerRowChoice}
                    onChange={(e) =>
                      setHeaderRowChoice(e.target.value === 'none' ? 'none' : Number(e.target.value))
                    }
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs"
                  >
                    <option value="none">No header (Column 1, Column 2…)</option>
                    {candidateHeaderRows.map((row, idx) => (
                      <option key={idx} value={idx}>
                        Row {idx + 1}: {row.slice(0, 3).map((c) => (c === null ? '∅' : String(c))).join(' | ')}
                      </option>
                    ))}
                  </select>
                  {ignoredAboveCount > 0 && (
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      {ignoredAboveCount} row{ignoredAboveCount === 1 ? '' : 's'} above header ignored.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="import-decimal-select" className="block text-xs font-semibold text-[var(--text-muted)]">
                    Decimal Separator
                  </label>
                  <select
                    id="import-decimal-select"
                    data-testid="import-decimal-select"
                    value={decimalSeparator}
                    disabled={!decimalCommaAllowed}
                    onChange={(e) => setDecimalSeparator(e.target.value as DecimalSeparator)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs disabled:opacity-50"
                  >
                    <option value=".">Point (.) — standard</option>
                    {decimalCommaAllowed && <option value=",">Comma (,) — European</option>}
                  </select>
                  {!decimalCommaAllowed && (
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Comma decimal disabled when CSV delimiter is comma.
                    </p>
                  )}
                </div>
              </div>

              {/* Column Mapping */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="import-x-col" className="block text-xs font-semibold text-[var(--text-muted)]">
                    X Column
                  </label>
                  <select
                    id="import-x-col"
                    data-testid="import-x-col"
                    value={xColumn}
                    onChange={(e) => setXColumn(Number(e.target.value))}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs"
                  >
                    {headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="import-y-col" className="block text-xs font-semibold text-[var(--text-muted)]">
                    Y Column
                  </label>
                  <select
                    id="import-y-col"
                    data-testid="import-y-col"
                    value={yColumn}
                    onChange={(e) => setYColumn(Number(e.target.value))}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs"
                  >
                    {headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="import-err-mode" className="block text-xs font-semibold text-[var(--text-muted)]">
                    Y Error Bars (visual)
                  </label>
                  <select
                    id="import-err-mode"
                    value={errMode}
                    onChange={(e) => setErrMode(e.target.value as typeof errMode)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs"
                  >
                    <option value="none">None</option>
                    <option value="symmetric">Symmetric (±σ)</option>
                    <option value="asymmetric">Asymmetric (+σ / −σ)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="import-series-name" className="block text-xs font-semibold text-[var(--text-muted)]">
                    Series Name
                  </label>
                  <input
                    id="import-series-name"
                    type="text"
                    maxLength={MAX_NAME_CHARS}
                    value={seriesName}
                    onChange={(e) => setSeriesName(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs"
                  />
                </div>
              </div>

              {errMode !== 'none' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="import-err-plus" className="block text-xs text-[var(--text-muted)]">
                      {errMode === 'symmetric' ? 'Uncertainty Column (±)' : 'Upper Error Column (+)'}
                    </label>
                    <select
                      id="import-err-plus"
                      value={errCol}
                      onChange={(e) => setErrCol(Number(e.target.value))}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs"
                    >
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                  {errMode === 'asymmetric' && (
                    <div>
                      <label htmlFor="import-err-minus" className="block text-xs text-[var(--text-muted)]">
                        Lower Error Column (−)
                      </label>
                      <select
                        id="import-err-minus"
                        value={errMinusCol}
                        onChange={(e) => setErrMinusCol(Number(e.target.value))}
                        className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 text-xs"
                      >
                        {headers.map((h, i) => (
                          <option key={i} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* Validation Summary */}
              <div
                data-testid="import-validation-summary"
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--status-success)]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span data-testid="import-used-count">
                      {previewTableAndSeries.validation.points.length} valid rows
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--status-warning)]">
                    <AlertCircle className="h-4 w-4" aria-hidden="true" />
                    <span data-testid="import-excluded-count">
                      {previewTableAndSeries.validation.excluded.length} excluded rows
                    </span>
                  </span>
                </div>

                {previewTableAndSeries.validation.excluded.length > 0 && (
                  <ul className="space-y-1 text-xs text-[var(--text-muted)]">
                    {previewTableAndSeries.validation.excluded.slice(0, 6).map((ex) => (
                      <li key={ex.sourceRow} className="font-mono-tabular">
                        Row {ex.inputRowNumber} ({ex.origin}): {formatExclusionReason(ex.reason)}
                        {ex.xRaw || ex.yRaw ? ` — [${ex.xRaw}, ${ex.yRaw}]` : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Preview Table (first 8 rows) */}
              <div
                tabIndex={0}
                role="region"
                aria-label="Import data preview"
                className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]"
              >
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-2)]">
                      {headers.map((h, i) => (
                        <th key={i} scope="col" className="px-2.5 py-1.5 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dataRows.slice(0, 8).map((row, r) => (
                      <tr key={r} className="border-b border-[var(--border-subtle)]/50">
                        {headers.map((_, c) => (
                          <td key={c} className="font-mono-tabular px-2.5 py-1">
                            {row[c] === null || row[c] === undefined ? '' : String(row[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Target mode */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="import-target"
                      checked={importTarget === 'replace'}
                      onChange={() => setImportTarget('replace')}
                    />
                    Replace workspace (snapshots previous)
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="import-target"
                      disabled={!canAddSeries}
                      checked={importTarget === 'add'}
                      onChange={() => setImportTarget('add')}
                    />
                    Add as new table &amp; series {!canAddSeries ? '(max reached)' : ''}
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="min-h-[40px] rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="import-commit-btn"
                    onClick={() => void handleCommit()}
                    className="min-h-[40px] rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
                  >
                    Import into workspace
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
