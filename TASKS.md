# Plotevia v1.1 - Tasks & Verification Ledger

Statuses: `todo` | `in-progress` | `implemented-untested` | `verified` (requires test path + passing command output) | `deferred` | `blocked`

## MUST Requirements (M1–M18)

| ID | Requirement | Status | Test Path & Evidence |
|---|---|---|---|
| M1 | First visit (no autosave): calibration dataset visibly plotted; picker offers 3 examples | verified | `e2e/journey-a.spec.ts`, `src/test/schema.test.ts` — `npm run verify` (9 files, 47 unit tests), `$env:ALL_BROWSERS='1'; npx playwright test` (63/63 cross-browser) |
| M2 | Guided paste, CSV, XLSX imports (sheet, header, decimal sep, X/Y mapping, preview) | verified | `src/test/import.test.ts`, `e2e/journey-b.spec.ts`, `e2e/journey-d-mobile.spec.ts`, `e2e/release-hardening.spec.ts` (`read-excel-file` v9.3.20 + `xlsxSafe.ts` lazy single-sheet & `#DIV/0!` preservation + PapaParse `dynamicTyping: false`) |
| M3 | Strict numeric parsing with raw/parsed values, exclusion reasons and counts | verified | `src/test/parsing.test.ts` (all 8 PRD §4.2 exclusion reasons + static `parseFloat` audit), `src/test/import.test.ts`, `e2e/journey-b.spec.ts` (6 valid, 3 excluded), `e2e/release-hardening.spec.ts` |
| M4 | Keyboard-operable table: edit cell, add/delete row, append column, rename header, sort by X | verified | `e2e/keyboard-flow.spec.ts` (ARIA grid arrow navigation), `e2e/journey-b.spec.ts` (add row, edit, sort, undo) |
| M5 | 1–10 independently configurable series from 1–10 tables; tested with 5 series | verified | `src/test/plotlyAdapter.test.ts` (5-series fixture), `src/test/schema.test.ts` (5-series roundtrip), `e2e/journey-c.spec.ts` (multi-series) |
| M6 | XY scatter & line+markers, labels/units, bounds, linear/log validation, grid, legend, 3 presets | verified | `src/test/plotlyAdapter.test.ts` (log10 bounds), `src/test/schema.test.ts`, `e2e/journey-b.spec.ts`, `e2e/export-fidelity.spec.ts` |
| M7 | Full-precision hover, accessible data table, generated chart summary | verified | `src/features/chart/plotlyAdapter.ts` (`hovertemplate` + `customdata`), `src/features/chart/ChartFigure.tsx` (`<figure aria-describedby>`), `e2e/a11y-axe.spec.ts` |
| M8 | Stable linear/quadratic OLS, curve, equation with units, R², diagnostics, range, toggles, copy | verified | `src/test/numerics.test.ts` (QA §A 1–15 all passing), `e2e/journey-a.spec.ts` (`m=2 mV/g`, `b=1 mV`, `R²=1`, copy, SVG) |
| M9 | Symmetric/asymmetric visual-only Y error bars | verified | `src/test/numerics.test.ts` (A15: omitted bar preserves point, `"unweighted OLS"`), `e2e/export-fidelity.spec.ts` |
| M10 | Export preview matching PNG (1×/2×/3×), SVG, long CSV, JSON/TXT summary | verified | `e2e/export-fidelity.spec.ts` (IHDR `1800×1200` PNG, >24 MP rejected, 120-char wrapped SVG, Lab Paper preset independent of UI theme, CSV negative roundtrip, JSON/TXT summaries), `src/test/csvExport.test.ts` |
| M11 | Versioned `.plotevia.json` save & `.plotevia.json`/`.plotlab.json` open, schema v1 compatibility (`app: "plotlab"`), no data loss on corrupt input | verified | `src/test/schema.test.ts` (duplicate ID rejection & 25 MiB compact fallback), `src/test/compatibility.test.ts`, `e2e/journey-c.spec.ts`, `e2e/rebrand-compatibility.spec.ts` |
| M12 | IndexedDB (`plotlab`) autosave, previous-workspace recovery, failure warnings, error boundaries | verified | `e2e/autosave-recovery.spec.ts` (`P0-3` paused second tab non-clobber), `e2e/rebrand-compatibility.spec.ts`, `src/main.tsx` (outer `ErrorBoundary`) |
| M13 | Undo and redo bounded to 100 committed changes | verified | `e2e/journey-b.spec.ts`, `e2e/release-hardening.spec.ts` (single-step coalesced title undo), `src/app/store.ts` (`MAX_UNDO_STEPS = 100`) |
| M14 | Dark/light UI, responsive at 390, 768, 1366, 1920 px without page-wide overflow | verified | `e2e/journey-d-mobile.spec.ts`, `e2e/release-hardening.spec.ts` (`>= 44×44 px` mobile targets), `docs/screenshots/*.png` visually inspected |
| M15 | Keyboard-only core flow, accessible chart equivalent, axe clean, WCAG color tokens | verified | `e2e/keyboard-flow.spec.ts`, `e2e/a11y-axe.spec.ts` (0 serious/critical violations across Chromium/Firefox/WebKit), `e2e/release-hardening.spec.ts` (dialog focus trap & Escape restore), `src/test/designTokens.test.ts` |
| M16 | Honest privacy statement, CSP (`_headers`), cross-origin guard, About/Privacy/Help/License | verified | `e2e/fixtures.ts` (active `page.route` abort guard + non-304 strict CSP assertion), `e2e/journey-d-mobile.spec.ts`, `scripts/verify.mjs` (`dist/_headers`, `dist/LICENSE.txt`, `dist/THIRD_PARTY_NOTICES.txt`) |
| M17 | Documented file/row/col/point/export limits; safe handling of hostile inputs | verified | `src/test/import.test.ts` (ZIP bomb, malformed CSV quotes), `src/test/schema.test.ts`, `src/test/parsing.test.ts`, `e2e/release-hardening.spec.ts` (>50k point export disable), `e2e/export-fidelity.spec.ts` (>24 MP rejection) |
| M18 | Clean install, `verify`, CI cross-browser E2E, README, MIT LICENSE + third-party notices, TASKS, PRELAUNCH_AUDIT, REBRAND_REPORT, RELEASE_REPORT | verified | `.github/workflows/ci.yml`, `README.md`, `LICENSE`, `GEMINI_REMEDIATION_PROMPT.md`, `docs/PRELAUNCH_AUDIT.md`, `docs/REBRAND_REPORT.md`, `docs/RELEASE_REPORT.md`, `npm run verify` (47/47 unit), Chromium+Firefox+WebKit E2E (63/63) |

## SHOULD Requirements (S1–S8) — Implemented after M1–M18

| ID | Enhancement | Status | Notes / Evidence |
|---|---|---|---|
| S1 | Coefficient standard errors (unweighted OLS) | verified | `src/test/numerics.test.ts` A14 (`SE(m)=0.031268858`, `SE(b)=0.060887354`), constant/near-constant SE guards, `src/features/analysis/FitPanel.tsx` |
| S2 | Points-outside-visible-range notice | verified | `e2e/journey-d-mobile.spec.ts` (`outside-range-notice` verified when manual X min hides points) |
| S3 | Cross-tab single-writer lock (`navigator.locks` + BroadcastChannel fallback) | verified | `e2e/autosave-recovery.spec.ts` (`P0-3: Paused second tab cannot overwrite IndexedDB previous or current backup`) across Chromium, Firefox, WebKit |
| S4 | Local Firefox / WebKit Playwright verification | verified | `$env:ALL_BROWSERS='1'; npx playwright test` — **63/63 passed** (**21/21** Chromium, **21/21** Firefox, **21/21** WebKit); `z.config({ jitless: true })` resolves Firefox vendor CSP check |
| S5 | Idle prefetch of lazy chunks + offline-after-full-load test | verified | `src/App.tsx` idle prefetch + `e2e/journey-d-mobile.spec.ts` (`context.setOffline(true)` fit/edit/SVG/CSV) |
| S6 | Contextual math help popovers (R², log axes, uncertainty, coefficients) | verified | `src/features/analysis/FitPanel.tsx` (`Fit help`) & `src/features/chart/StylePanel.tsx` (`Scale help`) |
| S7 | Restore chart defaults action | verified | `src/features/chart/StylePanel.tsx` (`restore-chart-defaults-btn`) |
| S8 | Persistent storage request (`navigator.storage.persist()`) | implemented-untested | Implemented in `src/features/projects/storage.ts` and invoked in `initializeApp()` |

## Release Hardening Summary (Commits `fbea02a`, `6a536d7`, `de03506`, `1de5f8d`)

- **All 3 P0 blockers & 8 P1 issues resolved:** Verified in `docs/PRELAUNCH_AUDIT.md` Remediation Verification Addendum and `GEMINI_REMEDIATION_PROMPT.md`.
- **Verification totals after hardening:** `npm run verify` passes ESLint (0 errors/warnings), `tsc --noEmit` (0 errors), Vitest (**9 files, 47 unit tests**), production build + `dist/_headers` + `dist/LICENSE.txt` + `dist/THIRD_PARTY_NOTICES.txt`; cross-browser Playwright E2E (`$env:ALL_BROWSERS='1'; npx playwright test`) passes **63 / 63** (**21/21** Chromium, **21/21** Firefox, **21/21** WebKit) under an active network-abort & non-304 strict CSP guard.

## Deferred Items (Forbidden for v1)
Bar/categorical charts, PDF/print view, service worker offline launch, `scattergl`/downsampling, per-point fit exclusions/subranges, weighted/cubic/higher-degree fits, residual/confidence-band plots, X error bars, date axes, secondary Y axis, drag row reordering, deleting referenced columns, right inspector panel, in-browser project library, i18n.
