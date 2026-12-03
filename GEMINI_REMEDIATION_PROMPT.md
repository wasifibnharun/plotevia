# Consolidated Pre-Launch Remediation Brief — Plotevia

Execute a single, autonomous release-hardening pass on branch `refactor/plotevia-rebrand` against the findings recorded in `docs/PRELAUNCH_AUDIT.md`. Preserve Plotevia branding (`APP_NAME = 'Plotevia'`, `APP_TAGLINE = 'Scientific graphing, beautifully simple.'`, `REPO_URL = null`), the zero-backend static SPA architecture, strict `script-src 'self'` CSP (zero `unsafe-eval`), and 100% backward compatibility with `.plotlab.json` (`schemaVersion: 1`, `app: "plotlab"`) and IndexedDB (`plotlab` / `workspace` / `current` / `previous`).

---

## P0 Release Blockers & Acceptance Criteria

### P0-1 — Extreme-Scale Regression Stability & Consistency
- **Reproduction:** Large-scale `X`/`Y` datasets near `1e155` or subnormal/near-constant values causing `sumSq` overflow, zero-curvature collapse in quadratic OLS, underflow to subnormals without range diagnosis, or `±1e308` overflow during `sampleFitCurve`.
- **Acceptance Criteria:**
  - Preserve centered two-pass linear OLS and scaled Householder-QR quadratic OLS (`src/domain/numerics.ts`).
  - Use overflow-safe scaling (`correctedMean`, `safeScaleConvert`, `residualL2Norm`) so `x ~ 1e155` yields accurate coefficients and `fitQuadraticOLS` handles small non-zero curvature (`~1e-300`) cleanly.
  - Detect numeric overflow/underflow into `numeric-range`, keep equation/summary/plotted curve strictly consistent, prevent ±Infinity in `sampleFitCurve` via linear interpolation fallback at `±1e308`, and guard constant/near-constant `Y` standard errors cleanly.
  - Verify via regression tests in `src/test/numerics.test.ts`.

### P0-2 — Schema, Header/Name Bounds & 25 MiB Project Roundtrip Integrity
- **Reproduction:** Duplicate series/table IDs accepted silently by `PlotLabProjectSchema`, >200-char headers overflowing clamping on disambiguation, and projects just under `25 MiB` failing `serializeProject` due to pretty-print `JSON.stringify(..., null, 2)` overhead.
- **Acceptance Criteria:**
  - Enforce `MAX_HEADER_CHARS` (200), `MAX_NAME_CHARS` (160), `MAX_TITLE_CHARS` (400), and `MAX_UNIT_CHARS` (40) across domain parsing/disambiguation, `ImportWizard`, `DataTable`, `SeriesPanel`, and `StylePanel`.
  - Reject duplicate `table.id` or `series.id` values inside `PlotLabProjectSchema`.
  - Use compact JSON fallback inside `serializeProject` when pretty JSON exceeds `25 MiB` (while compact size is `<= 25 MiB`) and throw an explicit error above `25 MiB`; validate proposed imports against `PlotLabProjectSchema` and `serializeProject` before mutating store state.
  - Verify via regression tests in `src/test/schema.test.ts` and `src/test/import.test.ts`.

### P0-3 — Multi-Tab Autosave & Snapshot Recovery Safety
- **Reproduction:** A paused secondary tab (multi-tab lock denied) flushing IndexedDB on `replaceWorkspaceSafely`, `restorePreviousWorkspace`, or `pagehide`/`visibilitychange`, clobbering `current` or `previous` backups owned by the active writer tab; `snap.ok` failure ignored on restore.
- **Acceptance Criteria:**
  - Gate `scheduleAutosave`, `flushAutosaveNow`, `replaceWorkspaceSafely`, `restorePreviousWorkspace`, and `recoverFromCorruptAutosave` (`src/app/store.ts`) on `!autosavePaused && autosaveStatus !== 'paused'`.
  - Check `snap.ok` before overwriting active state in `restorePreviousWorkspace` and surface explicit errors without data loss.
  - Only flush autosave on `pagehide`/`visibilitychange` (`src/App.tsx`) when `autosaveStatus === 'saving'`, preventing clean reloads from overwriting corrupt/backup records.
  - Ensure `addSeriesFromTable` generates collision-free series IDs.
  - Verify multi-tab non-clobbering behavior via `e2e/autosave-recovery.spec.ts`.

---

## P1 Defects & Acceptance Criteria

### P1-1 — Point Cap Enforcement, Log Axis Revalidation & One-Sided Manual Bounds
- **Reproduction:** Plotting >50,000 points attempting SVG/PNG export or running OLS before cap check; editing a cell to `<= 0` while log scale is active leaving stale log scale state; setting only `min` or only `max` on an axis ignored by `plotlyAdapter`.
- **Acceptance Criteria:**
  - Validate points and enforce the `50,000`-point total cap before running OLS (`computeDerived`), block empty plots cleanly, and disable **both** SVG and PNG export in `ExportDialog.tsx` when `exceedsLimit` is true.
  - Auto-revert invalid log X/Y axes to `linear` with a visible toast (`enforceLogAxisValidity`) when data edits introduce values `<= 0`.
  - Honor one-sided `min` or `max` axis bounds via `resolveAxisPlotlyRange` (`autorange: false`).
  - Verify in `src/test/plotlyAdapter.test.ts` and `e2e/release-hardening.spec.ts`.

### P1-2 — Export Title Wrapping & Small Export Layout Clipping
- **Reproduction:** Long 120-character titles without spaces (`"W".repeat(120)`) or narrow `300×300` custom exports overflowing/clipping horizontally in SVG/PNG output.
- **Acceptance Criteria:**
  - Wrap unspaced long titles to available export pixel width (`wrapAndEscapeTitleToWidth`) and scale top margin/title font size at narrow widths (`<= 360 px`).
  - Verify in `e2e/export-fidelity.spec.ts` (`300×300` bounding box containment).

### P1-3 — Import Quote Rejection, Row Provenance & Export Formula Safety
- **Reproduction:** CSVs with unterminated quotes accepted with silently corrupted rows; table edits/sorts losing original source row numbers; negative numbers vs formula prefixes mangled in excluded CSV rows.
- **Acceptance Criteria:**
  - Reject structural quote errors (`Quotes` / `MissingQuotes` / `InvalidQuotes`) in both worker (`importWorker.ts`) and sync (`importService.ts`) CSV parsers.
  - Track 1-based source provenance (`rowNumbers` on `DataTable`, `inputRowNumber` on `ValidPoint`/`ExcludedRow`) across `DataTable` add/delete/sort mutations, Plotly `customdata`, and CSV exports.
  - Export numeric values cleanly without formula quoting while escaping non-numeric formula-prefixed cells (`csv.ts`).
  - Verify in `src/test/import.test.ts` and `src/test/csvExport.test.ts`.

### P1-4 — Partial Asymmetric Error-Bar Rendering Fidelity
- **Reproduction:** Rows where one asymmetric error-bar bound (`plus` or `minus`) is missing or negative still trigger caps/partial bars on valid points via Plotly array indexing mismatches.
- **Acceptance Criteria:**
  - Require both non-negative `plus` AND non-negative `minus` on a row (`validation.ts`), and render a companion error-bar-only trace (`plotlyAdapter.ts`) when only a subset of points carries valid error bars so omitted rows draw zero caps.
  - Verify in `src/test/numerics.test.ts` and `e2e/release-hardening.spec.ts`.

### P1-5 — XLSX Error Cell Diagnostics, Bounded ZIP Inspection & Lazy Sheet Reading
- **Reproduction:** `read-excel-file` dropping `<c t="e">` cells (e.g. `#DIV/0!`) as empty cells; unbounded archive expansion risk on crafted ZIPs; eagerly decompressing all sheets on multi-sheet workbooks; worker abort listener leak on unmount/cancel.
- **Acceptance Criteria:**
  - Enforce `MAX_XLSX_ENTRIES` (500) and streaming `MAX_XLSX_EXPANDED_BYTES` (50 MiB via `DecompressionStream('deflate-raw')`) before parsing (`src/features/import/xlsxSafe.ts`).
  - Parse only the requested worksheet lazily on initial load and sheet switch, overlaying extracted `<c t="e">` error tokens (`#DIV/0!`, etc.) onto cell output for accurate excluded-row diagnostics.
  - Fix pre-aborted `AbortSignal` cleanup in `importService.ts` and cancel active worker imports on modal close/unmount (`ImportWizard.tsx`).
  - Verify against a genuine 2-sheet `.xlsx` fixture (`tests/fixtures/scientific-workbook.xlsx`) in `src/test/import.test.ts` and `e2e/release-hardening.spec.ts`.

### P1-6 — Modal Focus Trap/Restore, 44 px Touch Targets, Coalesced Undo & Outer ErrorBoundary
- **Reproduction:** `Tab`/`Shift+Tab` escaping open dialogs; `Escape` dropping focus to `<body>`; mobile buttons `< 44 px`; character-by-character typing flooding the 100-step undo history; root shell outside `ErrorBoundary`.
- **Acceptance Criteria:**
  - Implement `src/hooks/useDialogFocus.ts` and apply it across `InfoModal`, `ExportDialog`, `ImportWizard`, and `RecoveryModals`.
  - Enforce `>= 44×44 px` mobile interactive button targets in `ChartFigure.tsx` and `TopBar.tsx`.
  - Coalesce consecutive edits to the same text input (`coalesceKey` + `clearCoalesceKey` on blur) in `store.ts`, `TopBar.tsx`, `SeriesPanel.tsx`, and `StylePanel.tsx`.
  - Wrap `<App />` in an outer `<ErrorBoundary>` inside `src/main.tsx`.
  - Verify via `e2e/release-hardening.spec.ts` (`390×844` mobile & desktop).

### P1-7 — Cross-Browser Compatibility (Firefox & WebKit) & Active Network Guard
- **Reproduction:** Firefox logging CSP `eval` console errors from Zod v4 JIT probe (`allowsEval` / `new Function("")`) and failing cached `304` document CSP assertions; WebKit failing disk-path `setInputFiles` after a prior buffer upload; E2E fixture only logging cross-origin requests passively without aborting them.
- **Acceptance Criteria:**
  - Enable `z.config({ jitless: true })` at module initialization (`src/domain/project.ts` and `src/main.tsx`).
  - Upgrade `e2e/fixtures.ts` to actively abort cross-origin and non-GET requests (`page.route('**/*', ...)`) and assert a non-304 strict CSP document response (`sawCspDocumentResponse === true`).
  - Use buffer file uploads in `e2e/journey-b.spec.ts` and `e2e/a11y-axe.spec.ts` and ensure Chromium, Firefox, and WebKit ALL pass 100% of E2E and axe checks with zero console/page errors.

### P1-8 — Distributed License & Third-Party Notices
- **Reproduction:** Built `dist/` missing distributable `LICENSE.txt` and `THIRD_PARTY_NOTICES.txt` covering MIT/ISC/BlueOak runtime dependencies including Plotly and transitive XLSX unzip dependencies.
- **Acceptance Criteria:**
  - Generate `dist/LICENSE.txt` and `dist/THIRD_PARTY_NOTICES.txt` automatically during Vite `closeBundle` (`scripts/generate-notices.mjs`, `vite.config.ts`) across the full transitive runtime dependency tree in `package.json`.
  - Link both notice files from the UI License modal (`InfoModal.tsx`) and assert their presence and attribution (`MIT License`, `Plotly Technologies Inc.`) in `scripts/verify.mjs` and `.github/workflows/ci.yml`.

---

## Windows PowerShell Verification Commands

```powershell
npm ci
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

npm run verify
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$env:ALL_BROWSERS = '1'
npx playwright test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Remove-Item Env:ALL_BROWSERS -ErrorAction SilentlyContinue
node scripts/measure-perf.mjs
```
