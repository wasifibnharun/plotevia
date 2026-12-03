# PlotLab - Test Plan and Release Gate

## A. Mathematical golden tests (Vitest; tolerances normative)
Default: coefficient relative error ≤ 1e-10; R² absolute error ≤ 1e-12.
1. Linear exact x=[0,1,2,3,4], y=[1,3,5,7,9] → m=2, b=1, R²=1.
2. Quadratic exact x=[-2,-1,0,1,2], y=[3,2,3,6,11] → a=1, b=2, c=3, R²=1.
3. Constant Y: x=[0,1,2], y=[7,7,7] and y=[0.1,0.1,0.1] → |m| ≤ 1e-15·|ȳ|, b=ȳ, R² undefined with message; no NaN in UI or exports.
4. All X identical x=[2,2,2], y=[1,2,3] → linear and quadratic refused; no coefficients shown.
5. Too few: linear with 1 point; quadratic x=[0,0,1,1] (2 distinct) → refused.
6. Replicates allowed: x=[0,0,1,1,2,2], y=[0.9,1.1,2.9,3.1,4.9,5.1] → m=2, b=1, R² = 1 − 0.06/16.06; no error or exclusion.
7. Large offset linear: x=1e9+[0..4], y=2x+1 → m relative error ≤ 1e-9; |b−1| ≤ 1e-12·(|ȳ|+|m·x̄|); predictions at data X relative error ≤ 1e-12. Repeat with x=1e6+0.1·[0..4].
8. Large offset quadratic: x=1e5+[-2..2], y=(x−1e5)²+2(x−1e5)+3 → predictions relative error ≤ 1e-9; centered form at x₀=1e5 gives α=1, β=2, γ=3 (≤ 1e-9); raw-coefficient sensitivity warning shown.
9. Conditioning: x=[0,1,1+1e-12,1+2e-12] → quadratic refused (ill-conditioned). x=[0,1,1+1e-7,1+2e-7] → returned with conditioning warning.
10. Mixed validity: Y cells ["1","","abc","3","NaN","0","-2e-3"] with X=[0..6] → used rows 0,3,5,6 (the "0" is kept); exclusions by reason exactly: empty 1, non-numeric 1, non-finite 1.
11. Overflow: x=[1e200,2e200,3e200], y=2x → m=2 (≤ 1e-12), no ∞/NaN.
12. Tiny scale: x=[0..4], y=1e-20·(2x+1) → m=2e-20, b=1e-20, R²=1; not classified as constant Y.
13. n = p: linear with 2 points and quadratic with 3 points → R²=1 plus a "not informative" warning.
14. SAMPLE_NOISY.csv (linear) → m=2.00228571428571, b=0.0126666666666667, R²=0.999025440209081; if S1 is built, SE(m)=0.0312688582554, SE(b)=0.0608873537056. (Computed in the review two ways in double precision; reconfirm with spreadsheet LINEST.)
15. Error bars: finite and ≥ 0 only; negative/blank/text → bar omitted for that point, point still fitted; results say "unweighted OLS; error bars not used in fit".

## B. Import test cases
- CSV with comma, semicolon, tab, BOM, CRLF; quoted delimiters/newlines; duplicate headers; blank cells; unexpected extra columns.
- Paste from Excel with tabs/newlines; a header row, numeric and scientific notation.
- XLSX multiple sheets, dates/text columns, blank sheet, corrupt file, invalid file type, file too large.
- Every PRD §4.2 exclusion reason has a unit test; decimal-comma mode parses "3,14" as 3.14 in a semicolon CSV; "1,234" in decimal-point mode is `separator-ambiguous`; Windows-1252 "µm"/"°C" headers decode correctly; UTF-16LE (Excel "Unicode Text") imports.
- Missing mapped columns, deletion of referenced table/column, rows added after fit.
- Any parse failure surfaces a recoverable message and preserves existing work.
- Unit tests cover every PRD §4.2 exclusion reason and prove blanks never become zero; negative numeric values and duplicate X replicates are preserved. Row provenance raw/parsed plus ignored-above-header counts verified.
- XLSX and large CSV worker timeout/cancel tests, hard size limits and ZIP signature checks. Verify import does not mutate project before user confirms.
- CSV export: leading spreadsheet formula text protected, negative numeric fields unchanged, original numeric values round-trip.

## C. Chart and export
- Plot line/scatter and five separate series, no data, one point, 5k data points.
- Manual axis ranges including min>=max; invalid log domains gracefully prevented.
- Legend, colors/markers, fit curve and error bars match export.
- PNG at 2x and 3x; SVG readable in browser and vector editor. Long title, special symbols, subscript-like labels as plain text and high DPI.
- Export from light and dark presets, transparent/opaque option if offered.
- CSV protects spreadsheet formula-like text values while preserving valid negative numerics.
- Project JSON save, close/refresh/reopen, restores series, source rows, formatting, fits; corrupt JSON and future schema rejected gracefully.
- IndexedDB quota failure does not cause work loss without warning.
- PNG preset pixel dimension tests (Report 2× = 1800×1200). Reject >24-MP outputs; SVG remains vector. Export matches preview under selected chart preset, independent of UI theme; 120-character title and 40-character legend do not clip.
- Autosave: restore current; New/Open saves latest in-memory work into previous (even if 1-second debounce hasn't fired); recover corrupt current via previous/raw download; blocked IDB warning; multi-tab handling documented.
- Strict `.plotlab.json` Zod roundtrip deep-equal for all three samples plus 5-series fixture; corrupt/newer/oversized file doesn't modify project.

## D. Security/privacy and cost
- Network panel after page load shows no uploaded user data, analytics, trackers, LLM APIs, third-party fonts/CDNs, or unapproved runtime calls.
- Source has no Supabase, Firebase, paid SDK, API key, auth, server functions, billing, telemetry, or mandatory external dependency at runtime.
- No dangerouslySetInnerHTML with user-supplied content, `eval`, dynamic untrusted scripts, or external URLs loaded from project files.
- Dependencies checked for clear open-source licenses and known vulnerabilities, with documented decisions.
- No secrets or personal files in repository history.
- Every Playwright test uses a cross-origin and non-GET request guard. Run all E2E with equivalent deployed CSP headers; inspect `dist/_headers` for required policy and no `unsafe-eval`. Cloudflare Web Analytics disabled by owner.
- Static source contains no tracking pixel or runtime CDN/font; verify imported data never enters URL, logs or network requests.

## E. Usability/a11y/responsive
- At 390x844, 768x1024 and 1366x768: plot, data, analysis and export usable; no page-wide horizontal overflow.
- Complete core scenario using keyboard: sample -> plot -> fit -> export, focus visible; dialogs dismiss with Esc.
- Screen reader labels for controls, valid contrast, no color-only signals, reduced-motion handling.
- Browser smoke: Chromium, Firefox and WebKit locally where supported, real iOS Safari device check left for owner; visible chart, themes, import and export work.
- Long labels, dark/light theme, error banners, loading states, cleared storage and blocked IndexedDB.
- Required Playwright files: `journey-a`, `journey-b`, `journey-c`, `journey-d-mobile`, `keyboard-flow`, `a11y-axe`, `autosave-recovery`, `export-fidelity`; production-like CSP and network guard apply to all.
- axe reports zero serious/critical violations at 390 and 1366 widths in both themes for fresh, each import step, error state and export. Data table substitutes accessible point-by-point navigation; no requirement to tab through Plotly's SVG dots.
- Whole-page `scrollWidth <= clientWidth` at 390×844, 768×1024, 1366×768 for each view; custom toolbar and ARIA tabs keyboard-tested.

## F. Build and release evidence
- `npm ci` (or equivalent locked package install) succeeds on clean checkout.
- `npm run lint`, `npm run typecheck`, `npm test -- --run`, `npm run build`, `npm run test:e2e` pass; include scripts actually implemented.
- CI workflow green; no console errors in main journeys.
- README contains install/build/deploy details, screenshots, privacy, limitations, open-source license, credited dependencies.
- No public release until name/title conflict is assessed: another company already offers a plotting package named PlotLab.
- No deploy claim without visiting working live URL and verifying critical actions.
- Initial JS <=250 KB gzip excluding lazy chunks; report true Plotly chunk size and 5k-point rerender time in `docs/PERFORMANCE.md`.
- CI Chromium E2E passes on commit hash documented in release report; `TASKS.md` M1–M18 all show evidence-based `verified`; unverified S-items remain SHOULD or deferred. No conditional success without output.
- Pending human tasks (brand clearance, real iOS Safari, live site) clearly separated; no fake repo URL.

## Final defect rubric
- P0: data lost/corrupted; incorrect fit without warning; hidden uploaded data; user can't import/plot/export; fatal app error.
- P1: wrong axis units; chart export differs materially from preview; inaccessible core action; invalid log handling; broken mobile workflow.
- P2: minor animation, aesthetic inconsistency, optional PDF/export inconvenience.
Ship only when P0/P1 are cleared and known P2 issues are explicitly listed.
