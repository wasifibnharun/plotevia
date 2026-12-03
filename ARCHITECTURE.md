# PlotLab - Technical Architecture and Data Contract

## Deployment boundary
Static SPA served from Cloudflare Pages. All reading, parsing, graphing, computation, project serialization, and exports happen client-side. No server functions, server database, tokens, analytics, email, runtime CDN scripts, or AI model calls. Build uses npm packages locally; output is self-contained static assets in `dist/`.

`public/_headers` (copied into `dist`) applies to `/*`:
```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
Permissions-Policy: camera=(), microphone=(), geolocation=()
```
No `'unsafe-eval'`. The Vite preview used for browser tests must serve equivalent CSP headers, and the tests must inspect the built `dist/_headers`. Never add a root `404.html` that breaks Cloudflare's SPA fallback. Network guard rejects cross-origin requests, runtime POSTs and any upload; no Cloudflare Web Analytics.

## Preferred stack (validate current versions/license before install)
- React, TypeScript (strict), Vite, Tailwind CSS.
- - Plotly.js partial bundle `plotly.js-basic-dist-min` (scatter, bar, pie only), loaded via dynamic `import()`. Verify the license and version at install and record the chunk size in docs/PERFORMANCE.md. If the production CSP (see Privacy) fails without `'unsafe-eval'`, evaluate `plotly.js-strict-dist-min` (built without `new Function`, about 10% larger than standard builds, but it contains all trace types) and record the decision; never add `'unsafe-eval'` silently.
    - Thin custom wrapper (`Plotly.react`, `Plotly.purge`, ResizeObserver). Do not use react-plotly.js unless it is verified compatible with the installed React major.
    - No `scattergl` in v1 (WebGL traces are rasterized inside SVG export).
    - Config: `displayModeBar: false`, `displaylogo: false`, `showLink: false`, `showSendToCloud: false`, `showEditInChartStudio: false`. Our own accessible toolbar replaces the modebar.
    - Escape `&`, `<`, `>` in all user text passed to Plotly (title, labels, units, series names, hover) because Plotly interprets a subset of HTML tags. Unit test: `<b>x</b> & <a href="javascript:1">` renders literally.
    - Log axes: Plotly expects a log axis `range` in log10 units. The adapter converts project min/max, which are always stored in data units. Unit-tested.
    - Hover uses `hovertemplate` with per-point `customdata` (full-precision values and source row), not tick-based rounding.
    - Drag-zoom, pan and double-click reset write the resulting axis ranges to project state (undoable), so preview, project and export always agree. "Auto range" clears manual bounds.
    - Equation block: a Plotly annotation in paper coordinates, top-left inside the plot, one line per visible fitted series with `showEquationOnChart`: "<series name>: y = …, R² = …". The series name is always present, so meaning is not carried by colour alone.
- Papa Parse for CSV; `read-excel-file` v9+ browser API for XLSX (sheet selection via `readSheetNames`, `readSheet` as documented for installed version). Verify imports in the actual installed version. Do not use the stale npm `xlsx` package. XLSX can contain dates, errors, and booleans requiring explicit validation.
- Zustand or React Context for normalized project state (do not invent a complicated global store).
- IndexedDB via `idb` for autosaved projects; localStorage only for small UI preferences.
- Zod (or equivalent) for versioned project file validation.
- Vitest + React Testing Library + Playwright + axe-core / axe-playwright for automated testing.
- Optional small math utility or vetted permissively-licensed matrix package to solve least-squares regression robustly.
- Lucide icon set, native/browser fonts or bundled open-source fonts.
- Pin supported Node Active LTS using `.nvmrc` and `package.json` engines; pin Tailwind major version and use the corresponding setup. Review third-party dependency license/security before installation; record details in `docs/DECISIONS.md`.

## Clean component/service boundaries
```
src/
  app/              application shell, routes, providers, global store
  components/       accessible reusable primitives
  features/
    import/         clipboard, CSV, XLSX, mapping wizard
    data/           grid, edits, row validation, data transforms
    chart/          Plotly renderer, themes, axes, series, hover
    analysis/       regression controls and statistics UI
    export/         raster/vector/CSV/project/print exporters
    projects/       IndexedDB, open/save/version upgrades
  domain/
    project.ts      schema, version, types
    validation.ts   pure functions; typed warnings
    numerics.ts     pure regression + descriptive stats
    csv.ts          safe parse/export helpers
  hooks/
  test/             fixtures, regression correctness tests
public/
  examples/         optional static example data
```

## Versioned schema proposal (normative)
```
type Cell = string | number | null;   // number only from XLSX numeric cells; always finite
type Axis = { label: string; unit: string; scale: 'linear' | 'log';
              min: number | null; max: number | null };  // data units (never log10); null = auto
type PlotLabProject = {
  schemaVersion: 1;
  app: 'plotlab'; appVersion: string;
  id: string; name: string; createdAt: string; updatedAt: string;
  settings: { significantDigits: number };               // 3–10, default 6
  tables: Array<{
    id: string; name: string; headers: string[]; rows: Cell[][];
    source: { kind: 'sample' | 'csv' | 'paste' | 'xlsx' | 'blank';
              fileName: string | null; sheetName: string | null;
              headerRowIndex: number | null; decimalSeparator: '.' | ','; encoding: string | null };
  }>;
  series: Array<{
    id: string; name: string; tableId: string; xColumn: number; yColumn: number;
    errorBars: { mode: 'none' } | { mode: 'symmetric'; column: number }
             | { mode: 'asymmetric'; plusColumn: number; minusColumn: number };
    visible: boolean;
    style: { color: string /* #RRGGBB */;
             marker: 'circle' | 'square' | 'diamond' | 'triangle-up' | 'cross' | 'x';
             markerSize: number /* 3–16 */; showMarkers: boolean; showLine: boolean;
             lineWidth: number /* 0.5–6 */ };
    fit: { kind: 'none' | 'linear' | 'quadratic'; visible: boolean; showEquationOnChart: boolean };
  }>;
  chart: { title: string; x: Axis; y: Axis;
           theme: 'lab-paper' | 'modern-dark' | 'presentation'; legend: boolean; grid: boolean };
  export: { preset: 'report' | 'slide' | 'square' | 'custom'; width: number; height: number;
            scale: 1 | 2 | 3; transparent: boolean };
};
```
Rules: `rows` hold raw cell values (CSV/paste: decoded strings; XLSX: finite numbers or display strings). Edits overwrite raw cells and are undoable; "original data" means raw cell text before numeric parsing, and no second pristine copy is kept. Column indices are stable: columns may be appended and headers renamed, and deleting a column used by a series is blocked in v1. Parsed points, exclusions and fit results are never serialized; they are recomputed. The serializer asserts no NaN/∞. The schema may be refined once in Phase 0, then locked with save→open deep-equal tests for all examples and a 5-series fixture.

## Processing pipeline
1. Input bytes/text -> safe CSV/XLSX parser -> row preview.
2. Explicit header detection + mapping UI -> typed project table.
3. Per-series validator maps raw table rows to numeric points (X,Y, optional uncertainty) + reason-coded excluded rows.
4. Pure numerical functions calculate fit on validated full-precision data.
5. Presentation adapter renders plot traces and chart configuration; show exact declared fit and honest warnings.
6. Export adapter produces image/data/summary from the same project + computed results.
7. IndexedDB persistence saves the versioned project JSON (debounced with errors surfaced).

## Numerics requirements (normative)
Notation: n = valid points used by a series fit; p = parameter count (linear 2, quadratic 3). All tolerances are relative and scale-invariant; tests use exactly these values.

Point use
- A row is used iff its X and Y cells parse as finite numbers under PRD §4.2 Numeric parsing rules. Uncertainty cells never affect use or the fit; an invalid/missing uncertainty only omits that point's error bar and is counted as "error bar omitted".
- Duplicate X values are valid replicate measurements: never an error or exclusion (informational count only).
- Distinct X = exact floating-point inequality; near-duplicates are handled by conditioning checks below.

Stable arithmetic
- Means: corrected two-pass (m0 = Σv/n; m = m0 + Σ(v − m0)/n).
- Sums of squares/products: compute deviations in a scaled basis, and compute covariance/variance ratios before rescaling. Avoid rescaling intermediate powers when they would overflow; refuse a coefficient/range that is mathematically outside representable float precision with an explicit error.

Linear OLS, y = m·x + b
- Requires n ≥ 2 and ≥ 2 distinct X. With sx = sqrt(Sxx/n): if sx ≤ 1e-12·max|xᵢ| refuse ("X values are numerically identical; slope undefined").
- m = Sxy/Sxx on centered data; b = ȳ − m·x̄.

Quadratic OLS, y = a·x² + b·x + c
- Requires n ≥ 3 and ≥ 3 distinct X. Use t = (x − x̄)/sx and columns [1, t, t²]; solve by Householder QR (or SVD). Never form or invert XᵀX.
- cond = ‖R‖₁·‖R⁻¹‖₁. cond > 1e10: refuse ("ill-conditioned; coefficients would be unreliable"). 1e6 < cond ≤ 1e10: return with warning "coefficients may be imprecise".
- Curve, predictions and residuals are always evaluated in the centered basis. Raw a, b, c are derived by expansion for display. If |x̄|/sx > 1e4, warn "raw coefficients are sensitive to rounding" and also show the centered form y = α(x − x₀)² + β(x − x₀) + γ with x₀ = x̄.

R-squared
- SST = Σ(y − ȳ)², SSE = Σ(y − ŷ)².
- Constant Y: if max|yᵢ| = 0 or sqrt(SST/n) ≤ 1e-12·max|yᵢ| → R² is undefined, shown as "R² undefined (Y is constant)"; coefficients are still reported if X checks pass. UI never shows NaN/∞; exports write null plus a reason.
- Otherwise R² = 1 − SSE/SST. If the computed value lies outside [−1e-9, 1 + 1e-9], show a numerical warning; display is clamped to [0, 1].
- n = p: show R² = 1 with warning "n equals the number of parameters; R² is not informative".

Standard errors (SHOULD, S1; only when n > p)
- s² = SSE/(n − p). Linear: SE(m) = s/√Sxx, SE(b) = s·√(1/n + x̄²/Sxx).
- Quadratic: Cov = s²·R⁻¹R⁻ᵀ in the centered basis, propagated to raw coefficients through the linear expansion map J: Cov_raw = J·Cov·Jᵀ.
- Label: "standard error (unweighted OLS; assumes independent, constant-variance residuals)". No confidence intervals or p-values in v1.

Fit curve and range
- "Fit range" = [min x used, max x used]; user-selected sub-ranges are deferred.
- 256 samples over the fit range, no extrapolation; geometric spacing when the X axis is log. On a log Y axis, non-positive curve values are omitted and noted.
- Fits use full-precision parsed values of all used points, never rendered coordinates. v1 performs no display downsampling.

Presentation
- Default 6 significant digits (project setting 3–10). Scientific notation when |v| ≥ 1e6 or 0 < |v| < 1e-4. −0 shows as 0. Signs normalized ("y = 2x − 3").
- Coefficient units, only when both axis units are non-empty: slope and quadratic b → yUnit/xUnit; quadratic a → yUnit/xUnit²; intercept and c → yUnit. Compound units are parenthesized, e.g. N/(m·s). No simplification or conversion.
- Copy actions copy displayed text; JSON exports carry full precision (shortest round-trip `String(number)`).

Axes
- Manual min < max, both finite. A log axis is allowed only if every plotted value on that axis is > 0; otherwise the control is disabled and shows the offending count. Manual log bounds must be > 0.
- No unit conversion. No "accuracy %" or "scientifically verified" claims.

**Numerical safety note:** Do not claim that arbitrary finite IEEE-754 data guarantee finite fit coefficients or sums. Use scale-free intermediate ratios where possible, and when a mathematically valid result is outside representable precision, return a clear `numeric-range` failure rather than Infinity, NaN or an invented value. Preserve fitted predictions in the centered basis.

## Performance
- Input ceilings: CSV/TSV files ≤ 10 MB, pasted text ≤ 5 MB, XLSX ≤ 10 MB, `.plotlab.json` ≤ 25 MB. Tables ≤ 100,000 rows × 200 columns; cell text ≤ 10,000 chars; ≤ 10 tables and 10 series. At most **50,000 used points per project** may be plotted/fitted. Above the limit, explain actual vs allowed and suggest reducing input; never silently downsample.
- Output PNG memory bound: reject dimensions above 8192 physical px on either side or 24,000,000 output pixels total. SVG dimension max 4000 CSS px/side.
- Detect XLSX ZIP header `50 4B 03 04`; reject legacy OLE2 XLS signature `D0 CF 11 E0` explicitly; detect malformed/nonmatching file signatures. XLSX and CSV above 1 MB parse in a worker, with a **15-second** kill timeout, cancellation and lossless recovery of the current project. Parser memory/resource limits must be enforced where library supports them; worker timeout alone is not a zip-bomb guarantee.
- Lazy-load Plotly, XLSX and export heavy code; after first render, idle-prefetch async chunks where practical. Only promise offline operations once dependencies are fully loaded. Keep initial JS ≤ 250 KB gzip excluding lazy chunks; measure and document actual Plotly chunk.
- Record time to re-render 5,000 points on the testing machine; > 1 s is a P1 performance finding. Avoid wasteful global rerenders; use semantic grid and row virtualization above 1,000 rows while preserving keyboard access.
- Full vector SVG export requirement forbids `scattergl`; no display downsampling in v1. Prefetch/workers must not violate CSP.

## Privacy/security/robustness
- Never transmit dataset values to remote endpoints; no URL, logs, telemetry, beacon, crash reports or third-party scripts. No imported project URL is fetched. User-supplied chart/title/text strings are HTML-escaped before Plotly receives them; never evaluate/import scripts from data.
- CSV numeric parsing is strict and audited against PRD §4.2. CSV export text is formula-protected while numeric negatives are preserved. All files have content/size checks, and project JSON is Zod-validated (bounded arrays and text length); reject unknown future schema versions without mutation. Strip unknown keys and avoid recursive deep merge.
- **Persistence and recovery contract (normative):** IndexedDB db `plotlab`, store `workspace`, keys `current` and `previous`. Debounced autosave 1 second after changes and best-effort on `pagehide` and hidden visibility. Before New, Open, sample change over modified work, and Clear, make a snapshot of **the latest in-memory workspace** into `previous` first; only commit replacement when the snapshot succeeds or the user explicitly consents to proceed after warning that auto-recovery is unavailable. This avoids a one-second autosave race where `current` is stale. The replace operation is undoable.
- Startup: restore a schema-valid `current` with its timestamp notice and Start fresh. A corrupt `current` is never silently deleted; offer Download raw autosave, Try previous and Start fresh. On IndexedDB unavailability, quota error or write failure, show persistent non-modal autosave-off warning, keep working in memory, retry on future edits and prominently offer Save project. Use `beforeunload` prompt only when autosave is failing AND unsaved changes remain.
- Multiple tabs: as SHOULD (S3) acquire a Web Lock `plotlab-autosave` for single-writer persistence, other tabs marked autosave paused. Fallback BroadcastChannel gives a warning when Web Locks unavailable; until S3 is verified, multi-tab collisions must be documented explicitly.
- Error boundaries around root, chart, editor, import and export; crashes offer Reload and Download the last good in-memory project snapshot without erasing IndexedDB. Bound all input arrays and file parsing operations.
- Project file open: check bytes, parse in try/catch, validate Zod schema including numerical finiteness and sizes; reject newer `schemaVersion` with friendly message; any failure leaves workspace intact. No NaN/Infinity in serialized project. Clear browser data deletes current and previous only after an explicit irreversible-action warning.

## Quality and deployment
- Required npm scripts: `dev`, `build`, `typecheck`, `lint`, `test`, `test:e2e`, `preview`, `verify`. `verify` runs lint, typecheck, unit tests and build in sequence using a cross-platform npm script (PowerShell 5.1 does not parse shell `&&` entered directly).
- Pure numeric/parse/schema modules tested by Vitest with QA §A all golden cases. Required named Playwright specs: `journey-a`, `journey-b`, `journey-c`, `journey-d-mobile`, `keyboard-flow`, `a11y-axe`, `autosave-recovery`, `export-fidelity`. Network guard is applied to every spec; Chromium E2E runs in GitHub Actions, Firefox and WebKit attempted locally and recorded.
- GitHub Actions CI runs `npm ci`, `npm run verify`, Chromium E2E and checks that `dist/_headers` has no `unsafe-eval`. `.nvmrc`, pinned lockfile, dependency license/security and `docs/PERFORMANCE.md` required. Keep source maps/user datasets out of production telemetry.
- Publish only after owner authorizes and verifies brand status. Cloudflare Pages static build command `npm run build` and output directory `dist`; site origin and live app must be manually checked before claiming deployment.
