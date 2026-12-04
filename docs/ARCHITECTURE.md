# Plotevia — Technical Architecture & Data Contract

## 1. Deployment Boundary & Security Model

Plotevia is a static Single-Page Application (SPA) built with React 19, TypeScript (strict mode), Vite 8, and Tailwind CSS 4, served from Cloudflare Pages (`dist/`). All file decoding, parsing, graphing, OLS regression fitting, project serialization, and figure/data exports run locally inside the browser. There are no server functions, accounts, remote databases, analytics, telemetry beacons, runtime CDN script/font loads, or external API calls.

[`public/_headers`](../public/_headers) is copied verbatim to `dist/_headers` and enforces:

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

- `unsafe-eval` is forbidden (`scripts/verify.mjs` and `.github/workflows/ci.yml` verify `dist/_headers` contains no `unsafe-eval`).
- Root `404.html` is omitted so Cloudflare Pages serves SPA fallback routes cleanly.
- Bundled third-party attributions (`dist/LICENSE.txt` and `dist/THIRD_PARTY_NOTICES.txt`) are generated automatically at build time by [`scripts/generate-notices.mjs`](../scripts/generate-notices.mjs).

---

## 2. Stack & Key Dependencies

- **UI & State:** React (`19.3.1`), TypeScript (`5.9.3`), Zustand (`5.1.0`), Lucide Icons (`1.86.0`), `@tanstack/react-virtual` (`3.14.31`).
- **Visualization:** Lazy-loaded `plotly.js-basic-dist-min` (`4.3.1`) via thin imperative wrapper ([`PlotlyChart.tsx`](../src/features/chart/PlotlyChart.tsx)) using SVG traces (`scatter`, no `scattergl` in v1) so SVG exports remain full vectors. Modebar is disabled (`displayModeBar: false`); an accessible React toolbar drives zoom, range reset, and export. User-supplied text passed to Plotly (title, axis labels/units, series names, hover text) is HTML-escaped in [`plotlyAdapter.ts`](../src/features/chart/plotlyAdapter.ts).
- **Parsing & Validation:**
  - CSV/TSV/Clipboard: `papaparse` (`5.7.1`) with `dynamicTyping: false`, structural quote rejection (`Quotes`, `MissingQuotes`, `InvalidQuotes`), BOM/UTF-16/UTF-8/Windows-1252 decoding, and strict grammar validation in [`src/domain/parsing.ts`](../src/domain/parsing.ts).
  - XLSX workbooks: Bounded ZIP directory validation (`MAX_XLSX_ENTRIES = 500`, streaming `MAX_XLSX_EXPANDED_BYTES = 50 MiB` via `DecompressionStream('deflate-raw')`) plus lazy single-sheet parsing using `read-excel-file` (`9.3.20`) and `<c t="e">` formula-error token preservation in [`src/features/import/xlsxSafe.ts`](../src/features/import/xlsxSafe.ts). Legacy OLE2 `.xls` signatures (`D0 CF 11 E0`) are explicitly rejected.
  - Project validation: `zod` (`4.6.7`) initialized with `z.config({ jitless: true })` so zero `new Function` / `eval` CSP probes occur across Firefox/Chromium/WebKit.
- **Persistence:** IndexedDB via `idb` (`8.0.4`); `localStorage` only for UI dark/light theme preference (`plotlab-ui-theme`).

---

## 3. Repository Module Structure

```text
src/
  app/
    store.ts              Zustand workspace state, undo/redo (coalesced text edits), FIFO-synchronized autosave lifecycle
  components/
    BottomDrawer.tsx      Collapsible data & validation drawer
    ErrorBoundary.tsx     Component & root shell error boundary with JSON recovery download
    InfoModal.tsx         About, Privacy, Help/Shortcuts, License & Notice links
    LeftPanel.tsx         Desktop inspector tabs (Data · Series · Fit · Style) & mobile tabs
    RecoveryModals.tsx    Corrupt-autosave, snapshot-warning, and clear-storage modals
    TopBar.tsx            Brand header, project title, undo/redo, New/Open/Save/Import, theme & Export triggers
  config/
    brand.ts              APP_NAME, schema v1 persistence constants, privacy copy, REPO_URL toggle
  domain/
    csv.ts                Formula-safe RFC-4180 long-format CSV exporter & JSON/TXT summary formatters
    examples.ts           Bundled calibration, spring, and noisy I–V example project builders
    limits.ts             Byte, row, column, character, ZIP, point, and export dimension caps
    numerics.ts           Corrected two-pass linear OLS, scaled Householder-QR quadratic OLS, SEs, 256-pt curve sampler
    parsing.ts            Strict cell grammar parser (the only permitted floating-point string parser via ESLint rule)
    project.ts            Zod schema v1 validator, safe parser, compact-fallback 25 MiB serializer
    validation.ts         Per-series X/Y/uncertainty row mapping, provenance tracking, and exclusion diagnostics
  features/
    analysis/             Regression controls & results display (FitPanel.tsx)
    chart/                Plotly lazy loader, SVG/layout adapter, toolbar, series & style panels
    data/                 Virtualized ARIA-grid data table with row add/delete, column append, X sorting
    export/               Dedicated preview-matched SVG/PNG/CSV/JSON/TXT exporter (ExportDialog.tsx)
    import/               Guided Web Worker import wizard (CSV/paste/bounded XLSX) with AbortSignal cancellation
    projects/             FIFO-serialized IndexedDB workspace storage adapter (storage.ts)
  hooks/
    useDialogFocus.ts     Modal Tab/Shift+Tab focus trap and Escape/unmount focus restoration
    useMediaQuery.ts      Responsive breakpoint hook
    useShortcuts.ts       Ctrl/Cmd+S, Ctrl/Cmd+Z, Ctrl/Cmd+Y, Ctrl/Cmd+Shift+Z shortcuts
  test/                   Vitest pure domain, compatibility, and race-condition suites
public/
  _headers                Cloudflare Pages strict security headers
  examples/               Bundled sample CSV datasets (SAMPLE_DATA.csv, SAMPLE_NOISY.csv, SAMPLE_QUADRATIC.csv)
tests/
  fixtures/               CSV, dual-sheet .xlsx, and legacy .plotlab.json compatibility fixtures
e2e/                      Playwright E2E, axe WCAG 2.2 AA, recovery, and cross-browser suites
```

---

## 4. Schema v1 & Backward Compatibility Contract

```ts
type Cell = string | number | null; // finite number only from XLSX numeric cells
type Axis = {
  label: string;
  unit: string;
  scale: 'linear' | 'log';
  min: number | null; // stored in data units (converted to log10 in plotlyAdapter when scale === 'log')
  max: number | null;
};

type PlotLabProject = {
  schemaVersion: 1;
  app: 'plotlab'; // retained for schema v1 & legacy .plotlab.json compatibility
  appVersion: string;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  settings: { significantDigits: number }; // 3..10, default 6
  tables: Array<{
    id: string;
    name: string;
    headers: string[];
    rows: Cell[][];
    rowNumbers?: number[]; // 1-based original input row provenance
    source: {
      kind: 'sample' | 'csv' | 'paste' | 'xlsx' | 'blank';
      fileName: string | null;
      sheetName: string | null;
      headerRowIndex: number | null;
      decimalSeparator: '.' | ',';
      encoding: string | null;
    };
  }>;
  series: Array<{
    id: string;
    name: string;
    tableId: string;
    xColumn: number;
    yColumn: number;
    errorBars:
      | { mode: 'none' }
      | { mode: 'symmetric'; column: number }
      | { mode: 'asymmetric'; plusColumn: number; minusColumn: number };
    visible: boolean;
    style: {
      color: string;
      marker: 'circle' | 'square' | 'diamond' | 'triangle-up' | 'cross' | 'x';
      markerSize: number; // 3..16
      showMarkers: boolean;
      showLine: boolean;
      lineWidth: number; // 0.5..6
    };
    fit: {
      kind: 'none' | 'linear' | 'quadratic';
      visible: boolean;
      showEquationOnChart: boolean;
    };
  }>;
  chart: {
    title: string;
    x: Axis;
    y: Axis;
    theme: 'lab-paper' | 'modern-dark' | 'presentation';
    legend: boolean;
    grid: boolean;
  };
  export: {
    preset: 'report' | 'slide' | 'square' | 'custom';
    width: number;
    height: number;
    scale: 1 | 2 | 3;
    transparent: boolean;
  };
};
```

- **Compatibility policy:** Saved projects download as `.plotevia.json` with `schemaVersion: 1` and `app: 'plotlab'`. Project Open accepts `.json`, `.plotevia.json`, and legacy `.plotlab.json`. Duplicate table/series IDs, unknown future `schemaVersion`s, and non-finite values are rejected cleanly without mutating the active project.
- **No derived state in JSON:** Validated points, excluded rows, and fit coefficients are recomputed deterministically from raw table cells on load and edit.

---

## 5. Processing Pipeline & Resource Limits

1. **Import:** Text/bytes decode -> worker/sync parse (`> 1 MB` runs in Web Worker with 15 s timeout and abort support) -> sheet/header/decimal/column mapping -> Zod schema + 25 MiB size validation -> atomic store commit.
2. **Validation:** Maps each series' `xColumn`, `yColumn`, and optional uncertainty columns to full-precision `ValidPoint[]` and reason-coded `ExcludedRow[]` while preserving original 1-based input row numbers across table edits and `Sort by X`.
3. **Analysis & Charting:** Enforces `MAX_PLOTTED_POINTS` (50,000) before OLS fitting; auto-reverts `log` axes to `linear` with a warning toast if data mutations introduce values `<= 0`.
4. **Hard Limits ([`limits.ts`](../src/domain/limits.ts)):**
   - CSV / XLSX upload: ≤ 10 MiB | Clipboard paste: ≤ 5 MiB | Project JSON: ≤ 25 MiB (compact fallback above 25 MiB pretty-printed)
   - XLSX archive bounds: ≤ 500 ZIP entries, ≤ 50 MiB expanded bytes
   - Table bounds: ≤ 100,000 rows × 200 columns, cell ≤ 10,000 chars, headers ≤ 200 chars, names ≤ 160 chars, title ≤ 400 chars, units ≤ 40 chars
   - Project bounds: ≤ 10 tables, ≤ 10 series, ≤ 50,000 total plotted points (never silently downsampled)
   - Export bounds: SVG/CSS width & height 300–4,000 px; PNG ≤ 8,192 px per side and ≤ 24,000,000 total pixels

---

## 6. Persistence, Multi-Tab Locking & Recovery Contract

- **IndexedDB keys (`plotlab` DB v1, `workspace` store):** `current` (active autosave) and `previous` (pre-replacement snapshot).
- **Serialized write queue:** `saveWorkspaceKey`, `clearStoredWorkspaces`, and `deleteCurrentWorkspaceOnly` execute sequentially through a FIFO queue (`writeQueue` in [`storage.ts`](../src/features/projects/storage.ts)).
- **Startup (`initializeApp`):** Idempotent via `initPromise` (safe under React `<StrictMode>`). Requests single-writer Web Lock `plotlab-autosave` (`BroadcastChannel('plotlab-tabs')` warning fallback when Web Locks are unavailable); secondary tabs enter `autosavePaused = true` and cannot overwrite IndexedDB `current` or `previous`.
- **Safe workspace replacement (`replaceWorkspaceSafely`):** Synchronously cancels any pending 1 s debounce timer and sets `autosaveStatus = 'saving'`, snapshots in-memory state into `previous`, applies the replacement (`New`, `Open`, or sample load), and flushes `current` before marking `saved`.
- **Corrupt-record protection:** When `current` fails parsing/validation on startup, `corruptAutosave` is populated, background/hide/replacement writes are gated off, the raw record stays intact in IndexedDB, and the user is offered **Download raw autosave**, **Try previous snapshot**, or **Discard corrupt autosave & start fresh**.

---

*Related docs:* [`SCIENTIFIC_METHODOLOGY.md`](./SCIENTIFIC_METHODOLOGY.md) · [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) · [`TESTING.md`](./TESTING.md) · [`DECISIONS.md`](./DECISIONS.md) · [`PERFORMANCE.md`](./PERFORMANCE.md)
