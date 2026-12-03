# PlotLab v1.1 - Tasks & Verification Ledger

Statuses: `todo` | `in-progress` | `implemented-untested` | `verified` (requires test path + passing command output) | `deferred` | `blocked`

## MUST Requirements (M1–M18)

| ID | Requirement | Status | Test Path & Evidence |
|---|---|---|---|
| M1 | First visit (no autosave): calibration dataset visibly plotted; picker offers 3 examples | todo | |
| M2 | Guided paste, CSV, XLSX imports (sheet, header, decimal sep, X/Y mapping, preview) | todo | |
| M3 | Strict numeric parsing with raw/parsed values, exclusion reasons and counts | todo | |
| M4 | Keyboard-operable table: edit cell, add/delete row, append column, rename header, sort by X | todo | |
| M5 | 1–10 independently configurable series from 1–10 tables; tested with 5 series | todo | |
| M6 | XY scatter & line+markers, labels/units, bounds, linear/log validation, grid, legend, 3 presets | todo | |
| M7 | Full-precision hover, accessible data table, generated chart summary | todo | |
| M8 | Stable linear/quadratic OLS, curve, equation with units, R², diagnostics, range, toggles, copy | todo | |
| M9 | Symmetric/asymmetric visual-only Y error bars | todo | |
| M10 | Export preview matching PNG (1×/2×/3×), SVG, long CSV, JSON/TXT summary | todo | |
| M11 | Versioned `.plotlab.json` save/open, strict schema checks, no data loss on corrupt input | todo | |
| M12 | IndexedDB autosave, previous-workspace recovery, failure warnings, error boundaries | todo | |
| M13 | Undo and redo bounded to 100 committed changes | todo | |
| M14 | Dark/light UI, responsive at 390, 768, 1366, 1920 px without page-wide overflow | todo | |
| M15 | Keyboard-only core flow, accessible chart equivalent, axe clean, WCAG color tokens | todo | |
| M16 | Honest privacy statement, CSP (`_headers`), cross-origin guard, About/Privacy/Help/License | todo | |
| M17 | Documented file/row/col/point/export limits; safe handling of hostile inputs | todo | |
| M18 | Clean install, `verify`, CI Chromium E2E, README, MIT LICENSE, TASKS, DECISIONS, RELEASE_REPORT | todo | |

## SHOULD Requirements (S1–S8) — Built only after M1–M18 verified

| ID | Enhancement | Status | Notes / Evidence |
|---|---|---|---|
| S1 | Coefficient standard errors (unweighted OLS) | todo | Pure domain computation ready in Phase 0 |
| S2 | Points-outside-visible-range notice | todo | |
| S3 | Cross-tab single-writer lock (`navigator.locks` + BroadcastChannel fallback) | todo | |
| S4 | Local Firefox / WebKit Playwright verification | todo | |
| S5 | Idle prefetch of lazy chunks + offline-after-full-load test | todo | |
| S6 | Contextual math help popovers (R², log axes, uncertainty, coefficients) | todo | |
| S7 | Restore chart defaults action | todo | |
| S8 | Persistent storage request (`navigator.storage.persist()`) | todo | |

## Deferred Items (Forbidden for v1)
Bar/categorical charts, PDF/print view, service worker offline launch, `scattergl`/downsampling, per-point fit exclusions/subranges, weighted/cubic/higher-degree fits, residual/confidence-band plots, X error bars, date axes, secondary Y axis, drag row reordering, deleting referenced columns, right inspector panel, in-browser project library, i18n.
