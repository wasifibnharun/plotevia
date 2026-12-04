# Plotevia — Verification & Quality Gate Specification

All automated checks run against the production-equivalent CSP (`script-src 'self'`, zero `unsafe-eval`) and an active cross-origin/non-GET request-abort guard.

---

## 1. Automated Commands

```bash
npm ci              # Clean locked install
npm run verify      # ESLint + tsc --noEmit + Vitest (10 files, 51 tests) + vite build + header/notice checks
npm run test:e2e    # Playwright Chromium E2E + axe WCAG 2.2 AA + network/CSP guard (21 specs/cases)
```

For cross-browser E2E (Chromium + Firefox + WebKit):

- **Bash:** `ALL_BROWSERS=1 npx playwright test`
- **PowerShell:** `$env:ALL_BROWSERS='1'; npx playwright test`

Performance & screenshot benchmark (`node scripts/measure-perf.mjs`) updates [`PERFORMANCE.md`](./PERFORMANCE.md) and [`docs/screenshots/`](./screenshots/).

---

## 2. Mathematical Golden Suite ([`src/test/numerics.test.ts`](../src/test/numerics.test.ts))

Normative tolerances: default coefficient relative error ≤ `1e-10`, R² absolute error ≤ `1e-12` (large-offset quadratic cases ≤ `1e-9`).

| Case | Test Scenario & Normative Expectation |
|---|---|
| A1 | Linear exact `x=[0,1,2,3,4], y=[1,3,5,7,9]` → `m=2, b=1, R²=1` |
| A2 | Quadratic exact `x=[-2,-1,0,1,2], y=[3,2,3,6,11]` → `a=1, b=2, c=3, R²=1` |
| A3 | Constant `Y` (`y=[7,7,7]` and `y=[0.1,0.1,0.1]`) → zero slope, `b=ȳ`, `R²` undefined with explicit message, no `NaN`/`Infinity` |
| A4 | Identical `X` (`x=[2,2,2]`) → both linear and quadratic refused with explicit error |
| A5 | Insufficient distinct `X` (1 point linear; 2 distinct `X` quadratic) → refused |
| A6 | Replicate `X` measurements (`x=[0,0,1,1,2,2]`) → retained and fitted (`R² = 1 - 0.06/16.06`) |
| A7 | Large offset linear (`1e9 + [0..4]` and `1e6 + 0.1*[0..4]`) → centered OLS maintains precision |
| A8 | Large offset quadratic (`1e5 + [-2..2]`) → centered form `α=1, β=2, γ=3` + sensitivity warning |
| A9 | Quadratic conditioning (`1+1e-12` refused as ill-conditioned; `1+1e-7` warns) |
| A10 | Mixed validity `["1","","abc","3","NaN","0","-2e-3"]` → exact `empty: 1`, `non-numeric: 1`, `non-finite: 1`, `"0"` preserved |
| A11 | Large-scale (`1e200` linear; `1e155` linear/quadratic) → scale-safe OLS without `SumSq` overflow |
| A12 | Tiny scale (`y = 1e-20*(2x+1)`) → valid slope/intercept, not misclassified as constant `Y`; subnormal underflow diagnosed cleanly as `numeric-range` |
| A13 | Exact parameter count (`n = p`) → `R²=1` with non-informative warning |
| A14 | `SAMPLE_NOISY.csv` → exact linear fit + unweighted OLS standard errors `SE(m)=0.031268858...`, `SE(b)=0.060887354...` |
| A15 | Error bars → finite `≥ 0` only; partial invalid asymmetric bounds omit bar cleanly while retaining point in unweighted fit |

---

## 3. Unit & Integration Suites (`src/test/`)

- [`parsing.test.ts`](../src/test/parsing.test.ts) — Strict decimal-point/comma grammar, Unicode minus, all 8 exclusion codes, static check blocking `parseFloat` outside `parsing.ts`.
- [`numerics.test.ts`](../src/test/numerics.test.ts) — Golden cases A1–A15 + `±1e308` curve sampling + near-constant `Y` SE guards.
- [`import.test.ts`](../src/test/import.test.ts) — Semicolon/tab/quoted CSVs, malformed quote rejection, 200-char disambiguated header clamping, bounded 2-sheet `.xlsx` `#DIV/0!` preservation, ZIP-bomb blocking, pre-aborted `AbortSignal` safety.
- [`schema.test.ts`](../src/test/schema.test.ts) — Versioned schema roundtrip, duplicate ID rejection, 5-series project check, 25 MiB compact fallback, future-version/NaN rejection.
- [`compatibility.test.ts`](../src/test/compatibility.test.ts) — Legacy `.plotlab.json` project loading, IEEE-754 float precision preservation, Plotevia summary/filename checks.
- [`csvExport.test.ts`](../src/test/csvExport.test.ts) — Formula-injection protection on text vs unprefixed negative numerics, BOM, provenance row numbering.
- [`plotlyAdapter.test.ts`](../src/test/plotlyAdapter.test.ts) — HTML escaping, log10 bound conversion, one-sided bounds (`min` or `max` only).
- [`hardening.test.ts`](../src/test/hardening.test.ts) — Pre-OLS 50,000-point limit enforcement, companion error trace on partial asymmetric error bars.
- [`autosaveRace.test.ts`](../src/test/autosaveRace.test.ts) — Synchronous `'saving'` state on `startBlank()`, `'previous'`-before-`'current'` ordering, mid-flush edit guard, timer cancellation on `clearAllAutosaveData()`, idempotent startup & corrupt write protection.
- [`designTokens.test.ts`](../src/test/designTokens.test.ts) — WCAG 2.2 AA contrast verification for all dark/light UI tokens and chart presets.

---

## 4. End-to-End Playwright Suites (`e2e/`)

Every spec imports [`e2e/fixtures.ts`](../e2e/fixtures.ts), which enforces active cross-origin/non-GET request blocking (`page.route`), non-304 `script-src 'self'` CSP header verification, zero uncaught page errors, and zero console errors:

1. `journey-a.spec.ts` — First-run calibration → Linear fit (`m=2, b=1, R²=1`) → copy equation → SVG export.
2. `journey-b.spec.ts` — Reject legacy `.xls` → import `tests/fixtures/journey-b.csv` (6 valid, 3 excluded) → edit/add/sort/undo → export PNG & CSV.
3. `journey-c.spec.ts` — Multi-series customization → save `.plotevia.json` → reload → reopen → corrupt/future JSON rejection.
4. `journey-d-mobile.spec.ts` — Responsive overflow checks (`390×844`, `768×1024`, `1366×768`), mobile import/fit/export, `outside-range-notice`, offline-after-load.
5. `keyboard-flow.spec.ts` — End-to-end keyboard-only navigation (`sample` → `fit` → `SVG export`), ARIA grid arrow editing, `Escape` dismissal.
6. `a11y-axe.spec.ts` — `@axe-core/playwright` WCAG 2.2 AA scan across dark/light themes, mobile/desktop, fresh, import steps, error alert, and export modal.
7. `autosave-recovery.spec.ts` — Reload recovery, pre-debounce `New` backup to `previous`, slow-IDB corrupt-autosave preservation & recovery, blocked IDB warning, paused second-tab lock protection.
8. `export-fidelity.spec.ts` — PNG IHDR `1800×1200` verification, >24 MP rejection, 120-char unspaced title wrapping inside `300×300`, theme-independent preset export, CSV/JSON/TXT verification.
9. `rebrand-compatibility.spec.ts` — Legacy `.plotlab.json` + seeded `plotlab` IndexedDB continuity + Plotevia UI/modal/metadata checks.
10. `release-hardening.spec.ts` — Log axis auto-revert, one-sided bounds, >50k export disable, partial asymmetric error bars, `390×844` focus trap/restore & `≥ 44 px` touch targets, single-step coalesced title undo, `.xlsx` `#DIV/0!` diagnostics & lazy sheet switch.

---

## 5. Build, Security & Notice Verification (`scripts/verify.mjs` & CI)

- `dist/_headers` exists and excludes `unsafe-eval`; `dist/404.html` does not exist.
- `dist/LICENSE.txt` (`MIT License`) and `dist/THIRD_PARTY_NOTICES.txt` (all transitive runtime dependency licenses including `Plotly Technologies Inc.`) are generated and verified on every build.
- Performance budgets: initial JS chunk (`index-*.js`) ≤ 250.00 KB gzip; 5,000-point render/re-render ≤ 1,000 ms (see [`PERFORMANCE.md`](./PERFORMANCE.md)).
- Real physical iOS Safari hardware testing and post-deploy Cloudflare header checks remain manual release-owner checks.

---

*Related docs:* [`ARCHITECTURE.md`](./ARCHITECTURE.md) · [`SCIENTIFIC_METHODOLOGY.md`](./SCIENTIFIC_METHODOLOGY.md) · [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) · [`PERFORMANCE.md`](./PERFORMANCE.md)
