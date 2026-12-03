# PlotLab - Product Requirements Document (PRD)
Version: 1.1 | Status: Audit incorporated / scope frozen for implementation | 2026-12-03

## 1. Vision and positioning
PlotLab is a zero-account, zero-cost, privacy-first scientific plotting workspace for turning measurements into clean charts and defensible analyses in minutes. Unlike generic dashboard builders, it prioritizes explicit X/Y column mapping, engineering units, numerical fit quality, error bars, report-grade export, and reproducible project files.

Tagline: Scientific graphing, made simple.

## 2. Target users and jobs-to-be-done
- Engineering student: paste experimental X and Y readings, check values, plot a scatter graph, fit a line, add proper axis units, export a lab-report figure.
- Researcher / lab instructor: import CSV/XLSX, compare multiple series, add error bars, choose fit, export vector chart and the numeric results.
- Teacher / presenter: load demo data, show fitted equation and R-squared, customize axes/title, and save a portable project file.

## 3. Product principles
1. Usable instantly without onboarding: sample data and an actionable empty state.
2. Scientifically honest: show fit assumptions, excluded/invalid data counts, units and precision; do not silently alter data.
3. Local-first: datasets stay inside the browser; projects are recoverable via download.
4. Polished but calm: beautiful by default, charts and controls prioritized over visual gimmicks.
5. Accessible: keyboard navigation, labels, focus states, contrast, light/dark mode.
6. Portable output: no watermark, no signup gate, no dependence on paid services.

## 4. MVP scope (MUST deliver)

### 4.0 v1 scope freeze (normative)

Only **M1–M18** are launch-blocking. **S1–S8** are worthwhile enhancements after every MUST is verified. **DEFER** items must not consume implementation time in v1. This matrix supersedes ambiguous wording elsewhere in this package.

| ID | MUST: verifiable launch requirement |
|---|---|
| M1 | First visit (no autosave): calibration dataset visibly plotted. Picker offers 3 documented examples. |
| M2 | Guided paste, CSV and XLSX imports, including sheet selection, header and decimal-separator selection, X/Y mapping, and validation preview. |
| M3 | Strict numeric parsing with raw values, parsed values, row-level exclusion reasons and counts. |
| M4 | Keyboard-operable table: cell edits, add/delete row, append column, rename headers, sort by X. |
| M5 | 1–10 independently configurable series from one or more tables; test with 5. |
| M6 | XY scatter and line+markers, labels/units, bounds, linear/log validation, grid, legend and 3 chart presets. |
| M7 | Full-precision point hover and equivalent accessible data table plus textual chart summary. |
| M8 | Numerically stable linear/quadratic OLS, fitted curve, equation with units, R², diagnostics, fitted range, visibility controls and copy. |
| M9 | Symmetric/asymmetric visual-only Y error bars (not weighted regression). |
| M10 | Export preview matching actual PNG (1×/2×/3×), SVG, long-format CSV, and JSON/TXT analysis summary. |
| M11 | Versioned `.plotlab.json` save/open, strict schema checks, no data loss on corrupt input. |
| M12 | IndexedDB autosave, previous-workspace recovery, failure warnings and error boundaries. |
| M13 | Undo and redo, bounded to 100 committed changes. |
| M14 | Dark/light UI, responsive without whole-page overflow at 390, 768, 1366 and 1920 px. |
| M15 | Keyboard-only core flow, accessible chart equivalent, axe serious/critical checks and accessible colors. |
| M16 | Honest local-processing privacy statement, CSP, cross-origin request guard, About/Privacy/Help/License. |
| M17 | Documented file, row, column, point and export limits; safe handling of hostile inputs. |
| M18 | Clean install and `verify`/E2E/CI, README, license, task log, decisions log and truthful release report. |

**SHOULD:** S1 coefficient standard errors; S2 visible-range notice; S3 cross-tab single-writer lock; S4 WebKit E2E; S5 idle-prefetch and offline-after-full-load test; S6 math help popovers; S7 restore chart defaults; S8 persistent-storage request. No SHOULD can delay launch when MUST items are ready.

**DEFER:** bar/categorical charts; PDF/print view; service worker/launch-while-offline; `scattergl` and downsampling; per-point exclusions and fit subranges; weighted/higher-degree fits, residual and confidence-band charts and hypothesis tests; X error bars; date axes; secondary Y axis; drag row reordering; deleting referenced columns; right inspector; in-browser project library; translations.


### 4.1 Landing + example dataset
- A first-time visitor sees the **calibration** example plotted immediately (unless a valid autosaved workspace exists); it is not gated behind a landing page. Picker also offers **spring** and **iv-noisy**.
- See the canonical dataset registry in `EXAMPLES_AND_FIXTURES.md`. Samples carry intended X/Y, units, uncertainty mapping, fit type and expected numeric results.
- State privacy accurately: "PlotLab runs entirely in your browser. Files you open or paste, and your projects, are processed on your device and never uploaded. Autosave uses your browser's storage (IndexedDB) on this device only. The site is served as static files by Cloudflare Pages; like any web host, Cloudflare receives standard request information (such as IP address and browser type) when you load the site. PlotLab itself adds no analytics, cookies or trackers."

### 4.2 Data input and editing
- Guided import via paste, CSV/TSV (Papa Parse with `dynamicTyping: false`), or XLSX (`read-excel-file` browser API), followed by source preview → sheet if applicable → header row/decimal separator → X/Y/error-bar mapping → validation summary → commit. A failed or canceled import does not mutate the active project.
- Show decoded raw cell values, parsed numeric values, source row and exclusion reasons; preserve full-precision finite XLSX numbers. Duplicate X values are valid replicates (informational only).
- Edit cells, add/delete rows, append columns, rename headers, sort by X. Lines connect points in table row order. The 100-step undo/redo history covers committed operations including import, New, Open and Clear; columns used by a series cannot be deleted in v1.
- Support 1–10 series from 1–10 project tables, testing the complete workflow with 5 series. Header and source-data provenance are preserved. Units are editable user text per axis; no automatic conversion.
- **Numeric parsing rules (normative).** Trim whitespace including U+00A0; map U+2212 Unicode minus to ASCII `-`. Decimal-point mode (default) accepts only `^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$`. Decimal-comma mode uses a comma decimal mark and is selectable only for non-comma delimiters. Neither accepts thousands separators. Validate the entire string against the grammar before `Number()`; never use `parseFloat()` or coerce blanks directly to zero. Preserve an actual numeric zero.
- Invalid value codes: `empty`, `non-numeric`, `non-finite`, `separator-ambiguous`, `out-of-range`, `underflow`, `date-unsupported`, `boolean`. Explicitly show the reason (and X/Y origin) for each excluded row. Strings `NaN`, `inf`, `Infinity` and spreadsheet errors are non-finite; a numeric spelling that overflows to ±Infinity is `out-of-range`; a nonzero number string that underflows to zero is `underflow`. Decimal-point text `1,234` is `separator-ambiguous`, never silently 1234. Numeric negatives (e.g. `-2e-3`) remain valid.
- CSV decoding: UTF-8, UTF-16LE or UTF-16BE BOM where present; otherwise strict UTF-8, with Windows-1252 fallback explicitly flagged. XLSX Date instances/date-formatted values show their display and are excluded as `date-unsupported`; boolean and error cells excluded. Spreadsheet paste uses displayed values, which may already be rounded.
- Header row defaults to first nonempty row containing a nonnumeric cell; user may choose any of first 50 rows or no header (`Column 1`, etc.). Duplicate names are disambiguated visually while preserving underlying names. Above-header rows are counted as ignored; ragged rows padded as empty values.
- Paste uses a focused input/textarea or `paste` event; do not require the privileged Clipboard API.

### 4.3 Charts
- Create precise **XY scatter** or **XY line+markers** charts, with 1–10 series and independent name, color, marker, marker size, line width and visibility.
- Titles, axis labels/units, auto/manual min/max, linear/log scale, grid, legend, chart presets `Lab Paper`, `Modern Dark`, `Presentation`; chart preset controls exported chart appearance independent of the surrounding UI theme.
- A logarithmic axis is allowed only if all plotted values on that axis are positive and manual bounds are positive. Manual min < max (both finite); invalid range or domain is explained, not silently changed. Axes store bounds in data units, never log10 units.
- Full-precision X/Y in mouse hover; keyboard and screen-reader access to actual points happens through the accessible data table and chart summary. Plot zoom/pan/range reset must update project state, so save/export reflects it.
- Plotting must use SVG-based XY traces in v1 (no `scattergl`) to preserve vector SVG export. Display is not secretly downsampled.
- Defer bar/categorical charts; prioritize quality and accessibility of XY tools.

### 4.4 Scientific analysis
- Fit per series: no fit, ordinary least-squares linear y = m x + b, quadratic y = a x^2 + b x + c. Cubic is post-MVP.
- Show equation, units where meaningful, coefficient values, R-squared, number of valid points, and the exact fit range/assumptions.
- Draw fit curve atop data with clear legend entry; allow toggling fit visibility.
- Use numerically stable algorithms: center/scale X where relevant; for quadratic use QR or comparably stable least-squares solver. Avoid naive matrix inversion.
- If fit is undefined (constant X, too few distinct points, ill-conditioned data), show explanation and do NOT invent coefficients.
- Support optional symmetric or asymmetric Y error bars when corresponding columns are mapped; do NOT imply error bars affect OLS fit. Weighted regression is out of MVP.
- Round only on presentation, preserve internal precision. Correct for low-noise near-zero variation and non-finite input.
- Provide a results panel with copyable equation and statistics.
- The equation may be toggled **on the chart** (with series name and R²) or in the results panel. Regression, R², coefficients, warnings, display precision and fit sampling follow `ARCHITECTURE.md` > `Numerics requirements (normative)`.

### 4.5 Export, project persistence
**Figure export (normative):**
- A dedicated dialog renders an export-size preview; **the exported file must match that preview**, not the resized on-screen workstation plot.
- Presets: Report **900×600**, Slide **1280×720**, Square **800×800**, Custom **300–4000 CSS pixels per side**. PNG scales **1×, 2×, 3×**; default Report 2× gives 1800×1200 pixels. SVG at selected dimension. To avoid browser memory exhaustion, reject **output above 24 million pixels or either dimension above 8192 physical pixels**, with actionable guidance to lower scale/size.
- Export uses the project's chart preset, never the UI light/dark mode. Opaque background by default; transparent optional with text contrast warning. Include title, labels/units, legend, points/error bars, fitted curves and enabled equation annotation. No controls, selections or hover traces.
- Programmatically wrap long titles, provide axis auto-margins and outside legend. Test a 120-character title and 40-character legend entry. Chart text uses Arial/Helvetica/Liberation Sans/system fallback rather than webfonts that may fail to export.
- Filename: `<sanitized-project-name>-<YYYYMMDD-HHmm>.<ext>`.

**Data and statistics export:**
- UTF-8 **with BOM**, CRLF RFC-4180 CSV in **long format**, columns: `series,source_row,x,y,y_err_plus,y_err_minus,status,reason`, including excluded rows by default. Numeric values use shortest-roundtrip `String(number)`. Text fields beginning with `=`, `+`, `-`, `@`, TAB or CR receive a leading apostrophe for spreadsheet formula safety; valid numeric fields (including negative values) are never prefixed.
- JSON and TXT summaries contain appVersion, time, project, units, and per-series method, number used/excluded with reason counts, fit kind/status/range, coefficients (full/display precision), R² (nullable with reason), optional standard errors and warnings, with the explicit method `unweighted OLS; error bars not used in fit`.

**Projects and recovery:**
- Save or open a strict, versioned `.plotlab.json` containing raw tables, series mappings, chart styling, fit settings and export settings. Reject corrupt, oversized or future-version files **without modifying active work**.
- IndexedDB autosave/recovery must follow the **Persistence and recovery contract** in ARCHITECTURE.md. New/Open/Clear/sample switching never silently destroy the previously active workspace.
- PDF generation/print view is deferred. README explains embedding exported SVG/PNG in a document.

### 4.6 Usability
- Starter sample visible immediately; meaningful blank and invalid states. Start blank creates X and Y headers and 10 empty rows.
- 100 committed undo steps, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl+Y, with native undo preserved within text inputs. Ctrl/Cmd+S saves project; Esc closes dialogs. Text edits coalesce into one history step on Enter/blur.
- Accessible chart equivalent/table and full keyboard path; minimum 44px mobile targets; responsive tab/sheet workflow; dark and light modes with AA contrast.
- About, Privacy, Help and License are functional pages or dialogs. GitHub repository link uses one `REPO_URL` constant, hidden until the real URL is configured; show missing link in release report rather than a dead link.
- Consistent validation, empty/recovery/progress states, no fake functional controls.

## 5. User journeys (acceptance criteria)
**Journey A — First-run calibration:** Given no autosave, the calibration sample is already plotted with mapped X=`Reference mass (g)` and Y=`Sensor output (mV)`. Choosing Fit → Linear yields slope **2 mV/g**, intercept **1 mV**, **R²=1**. The user copies the equation and downloads an SVG containing title, axis units, legend and fit line. No account.

**Journey B — Import/report:** User imports `tests/fixtures/journey-b.csv`, selects X=`Load (N)` Y=`Extension (mm)` and sees **6 used, 3 excluded** (Y empty, Y non-numeric, X empty). They edit axes and series style, enable the equation annotation, then export PNG and CSV consistent with the preview and row diagnostics.

**Journey C — Reopen and recovery:** User customizes two series, saves `.plotlab.json`, refreshes, and reopens it with all data and settings intact. New/Open/sample load preserves previous workspace for restore. Corrupt/future-version input never overwrites existing state; disabled IndexedDB warns and still lets user export.

**Journey D — Mobile/offline-after-load:** On a 390px viewport users can import, edit, fit and export with no page-wide horizontal overflow. After **all lazy features have loaded**, core operations work with the network disconnected; a service worker enabling an initial offline launch is deferred.

## 6. Nonfunctional requirements and concrete gates
- Runtime: only browser JavaScript/WebAssembly from bundled open-source packages; no paid API, backend functions, auth, or remote file upload.
- Deploy: static output directory `dist` to Cloudflare Pages. Cloudflare project may be created manually by owner; agent must not claim external deployment without verification.
- Performance: lazy-load heavy graphing/XLSX modules; target usable initial interface quickly on a midrange device. Interactive editing and 5,000-row plotting should remain responsive; establish measured performance budgets during implementation rather than promising arbitrary speed.
- Reliability: no uncaught exceptions on malformed inputs; downloadable project round trips; Chromium, Firefox and WebKit Playwright runs where supported, real-device iOS Safari listed as human verification, mobile viewport tests.
- Correctness: numerical fixtures verified against independently calculated expectations at sensible tolerances; test degenerate regressions.
- Privacy: no analytics or trackers by default, no API keys, no remote fonts/CDN dependency at runtime, no dataset transmission.
- Security: sanitize imported text in all UI and exports; never evaluate file content as code; enforce size/row limits with clear errors and safe failure modes.
- Accessibility: aim for WCAG 2.2 AA in core workflow; test with axe and keyboard.
- Quality gates: lint, TypeScript strict typecheck, unit tests, integration tests, E2E browser tests, production build and smoke tests.

## 7. Out of scope for v1
- Accounts, cloud sync, collaborative editing, invitations, paywalls, advertisements.
- AI plot suggestions, LLM explanations, external APIs.
- 3D plotting, advanced symbolic mathematics, nonlinear optimization, FFT, simulation, weighted regression, custom user scripting.
- Proprietary chart templates, multi-page scientific reports, direct submission to LMS.
- Recreating MATLAB, Origin, Excel, or Desmos in full.

## 8. Success measures (testable without tracking visitors)
- First-time tester can create and export a labeled calibration graph within 2 minutes.
- A student can import provided spreadsheet data, run linear regression, inspect exclusions, and save a project without instruction.
- Regression benchmark tests and SVG/PNG export tests pass.
- No secrets, endpoints, paid services, or account gates in app source.
- Good usability at 390px mobile and 1366px desktop, no fatal console errors.
- README includes GIF/screenshots, instructions, scientific limitations, privacy statement and reproducible self-hosting.

## 9. Honest claims and known limits
- OLS assumes fitted residual model and does not infer causation. R-squared is not always informative (especially for constant Y).
- Error bars represent displayed user-provided uncertainty, NOT automatically confidence intervals or weighted fitting.
- Browser storage can be cleared; downloadable project files are the durable backup.
- Extremely large datasets may exceed browser memory. Explicit limits reject oversized imports or visualizations; v1 never silently downsamples plot or fit data.
- Name PlotLab has existing usage in plotting software; branding clearance is a prelaunch responsibility.

## 10. Shipping criterion
The agent may declare a **release candidate** only after all M1–M18 are verified by named passing evidence and P0/P1 defects are cleared. Real-device testing, public branding clearance, GitHub publication and live-host verification require owner confirmation and must not be claimed by the agent.
