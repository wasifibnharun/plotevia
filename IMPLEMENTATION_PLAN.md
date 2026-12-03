# PlotLab - Autonomous Implementation Plan
Version 1.1 | Audit incorporated | 2026-12-03

## Execution policy
- `TASKS.md` tracks PRD **M1–M18 and S1–S8**. Allowed statuses: `todo`, `in-progress`, `implemented-untested`, `verified` (requires actual test path, command and passing output), `deferred` (with reason), `blocked` (external cause). Only verified counts as complete.
- Gate command: `npm run verify` (cross-platform package script chaining lint, typecheck, unit tests and build). `npm run test:e2e` once specs exist. Use `npm ci` for clean CI installs. Avoid shell `a && b` in PowerShell 5.1 user instructions.
- Required Playwright specs: `journey-a`, `journey-b`, `journey-c`, `journey-d-mobile`, `keyboard-flow`, `a11y-axe`, `autosave-recovery`, `export-fidelity` with a cross-origin/non-GET network guard fixture in all specs. Chromium CI is mandatory; Firefox and WebKit locally where available.
- Build vertical functionality **before visual polish**. Never remove/relax a test merely to pass; log genuine spec defects and evidence in docs/DECISIONS.md. Commit runnable tested code at phase gates; if blocked leave a precise resume point.
- Human-only real-device/browser visual checks, branding clearance, GitHub publication and live URL are marked "Pending human verification" in RELEASE_REPORT, never claimed as passed. End state without publishing is **release candidate**, not deployed or publicly released.

## Phase 0 - Repo foundation and testable scientific core
Tasks:
- Read all spec files and normalized M/S scope; check dependency version/license/security. Pin Node Active LTS, Tailwind major and lockfile. Create React + Vite + TS strict + Tailwind, Vitest, Playwright, axe, CI, .gitignore, MIT LICENSE, README, docs/DECISIONS.md, TASKS.md and reports directories.
- Define a strict Zod project schema and JSON roundtrip tests (3 samples plus five-series fixture), including corrupt files and future versions.
- Implement pure numeric parser (PRD §4.2), exclusion reason codes and golden tests; implement stable linear/quadratic fit module and QA §A cases 1–15 **before UI work**. Build modules to refuse unrepresentable numeric results.
- Confirm installed Plotly module/CSP integration in an isolated browser smoke spike; do not add unsafe-eval.
Gate: `npm ci` then `npm run verify` succeeds; all QA §A tests present and passing; relevant license/CSP choices logged. Commit.

## Phase 1 - End-to-end vertical slice
Tasks:
- Minimal dark/light shell with first-run calibration example, Plotly chart, selectable linear/quadratic fits, equation/R²/copy, PNG/SVG export (Report preset), IndexedDB `current` autosave and production CSP headers.
- Reach the exact **Journey A** behavior from the browser, not merely from unit tests. Chart title, axis titles/units, legend and fit trace survive SVG export.
Gate: `journey-a` Playwright passes: slope 2, intercept 1, R² 1; SVG includes fitted path/title/units/legend; network guard passes, `npm run verify` green. Commit. Delay decorative polish.

## Phase 2 - Import and editable data
Tasks:
- Paste/CSV/XLSX and sheet selection, source preview/header/mapping/decimal separator, row-level parsing diagnostics; implement workers/timeouts/limits and cancel without mutation.
- Editable accessible table with raw/parsed/invalid states, 10-series support (test 5), add/delete rows, append/rename column, sort by X, 100-step undo/redo.
- Add `tests/fixtures/journey-b.csv` and implement row count checks and malformed input tests.
Gate: `journey-b` passes: 6 used, 3 exclusions with exact reasons; add/edit/sort/undo work; invalid file leaves state untouched. `npm run verify`, E2E green. Commit.

## Phase 3 - Accurate graph studio and fit UX
Tasks:
- Complete scatter/line+markers, 3 chart presets, series controls, axes/title/units, log/auto/manual validation, zoom state, full precision hover and accessible table/summary.
- Symmetric/asymmetric Y error bars, fit overlays and on-chart equation toggle; contextual warnings for invalid fit/constant Y. No `scattergl` in v1.
- Finish design colors and accessible chart actions; test 5 series, long labels and empty/error states.
Gate: named chart/fit, keyboard-flow and axe specs pass; sampled exported plot uses same project chart state. Commit.

## Phase 4 - Export and robust project recovery
Tasks:
- Preview-driven Report/Slide/Square/Custom export, PNG scales, SVG, safe long CSV, full TXT/JSON summary and 24-MP output limit.
- Strict `.plotlab.json` save/open and autosave previous snapshot, reload restore, corrupt-current recovery, blocked-IDB warning, error boundaries, and export-fidelity tests.
- Avoid loss of unsaved in-memory work before New/Open/sample load by capturing it in `previous`; handle multiple tabs as S3 when mandatory gates have passed.
Gate: `journey-c`, `autosave-recovery` and `export-fidelity` E2E pass; no clipped title/legend; clean save/open; `npm run verify` green. Commit.

## Phase 5 - Responsive polish, accessibility, privacy and performance
Tasks:
- Match DESIGN_SYSTEM spec at 390, 768, 1366 and 1920 px; no page-wide horizontal overflow, consistent tab labels and accessible grid navigation. Test both themes.
- Enforce CSP and cross-origin guard, no third-party requests or POSTs; verify running tests under production-like Vite CSP; add About/Privacy/Help/License and honest hosting statement.
- Measure initial JS gzip (budget 250KB excluding lazy chunks), Plotly chunk and 5k-point re-render (target <=1 s). Create docs/PERFORMANCE.md and actual screenshots/demo steps. Fix P0/P1 regressions.
- Add eligible SHOULD items **only after** all M are verified; document deferrals openly.
Gate: Chromium E2E named specs pass, axe serious/critical zero in specified views, `npm ci`, `npm run verify`, `npm run test:e2e` clean. Document pending human checks and commit.

## Phase 6 - Owner-controlled publish readiness
Tasks:
- Prepare static `dist`, Cloudflare Pages configuration and deployment instructions; include README, MIT LICENSE, screenshots/OG card, no fake link/URL, no secrets and no credential-dependent build.
- Write docs/RELEASE_REPORT.md listing every M/S item and proof, unresolved issues, test results, actual git commit, limits, UI/browser reviews performed and **Pending human verification**.
- Do not create GitHub remote, push, create Cloudflare app or promote the PlotLab name before owner authorizes and clears brand conflict.
Gate: **release candidate ready**, not publicly shipped. Owner alone authorizes publish; verify the real URL only after actual deployment.

## Defect rubric
P0 = work lost, numerically incorrect results without warning, dataset leakage, core flow broken, fatal crash. P1 = clipped or wrong export, inaccessible core action, wrong axes/units, invalid log behavior, broken mobile/size limits, 5k chart render >1 second. P2 = decorative imperfections or SHOULD features. Never claim a release candidate with known P0/P1 defects.
