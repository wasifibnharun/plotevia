# PlotLab v1.1 — Release Candidate Report

**Status:** **Release Candidate** (NOT pushed to GitHub, NOT deployed to Cloudflare Pages)  
**Date:** 2026-12-03  
**Spec Baseline:** Audited v1.1 (`PRD.md`, `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `QA_RELEASE_CHECKLIST.md`)

---

## 1. Phase & Git Commit History
| Phase | Scope | Commit |
|---|---|---|
| Phase 0 | Repo foundation, pure scientific core (`numerics`, `parsing`, `project`, `validation`, `csv`), 33 unit tests (QA §A 1–15), Plotly CSP spike | `c84df9f` |
| Phase 1 | Vertical slice: Zustand store, IndexedDB storage, `PlotlyChart`, `ChartFigure`, `FitPanel`, `ExportDialog`, `journey-a` | `c6fa8bd` |
| Phase 2 | Import Web Worker (`papaparse` + `read-excel-file/web-worker`), `ImportWizard`, editable ARIA grid `DataTable`, shortcuts, `SeriesPanel`, `StylePanel`, `InfoModal`, `journey-b` | `24a766a` |
| Phase 3 | Graph studio, error bars, ARIA grid/dialog focus fixes, `keyboard-flow`, `a11y-axe` (390 & 1366, dark & light) | `0268ba9` |
| Phase 4 | `journey-c`, `autosave-recovery`, `export-fidelity` (IHDR PNG dimensions, >24 MP cap, 120-char wrapped SVG, CSV/JSON/TXT) | `74d2d6d` |
| Phase 5 | Responsive layout polish, S5 idle prefetch + offline-after-load (`journey-d-mobile`), 5,000-point benchmark (`docs/PERFORMANCE.md`), 4 screenshots | `fafebd4` |
| Phase 6 | `README.md`, finalized `TASKS.md`, `docs/RELEASE_REPORT.md`, clean release-candidate verification | *(Phase 6 commit)* |

---

## 2. Verification Evidence Summary

- **`npm run verify`** (`lint` + `typecheck` + `vitest run` + `vite build` + `dist/_headers` audit):
  - ESLint: 0 errors, 0 warnings (`no-eval`, `no-implied-eval`, `no-new-func`, and `parseFloat` restriction outside `src/domain/parsing.ts` enforced)
  - TypeScript strict (`tsc --noEmit`): 0 errors
  - Vitest: **7 test files, 35 tests passing**
  - Production build: `dist/_headers` verified present with `script-src 'self'` and zero `unsafe-eval`; zero `dist/404.html`
- **`npm run test:e2e`** (Playwright Chromium against `vite preview` serving production CSP headers + network guard):
  - **12 / 12 tests passing** across all 8 mandatory named specs:
    - `e2e/journey-a.spec.ts`
    - `e2e/journey-b.spec.ts`
    - `e2e/journey-c.spec.ts`
    - `e2e/journey-d-mobile.spec.ts` (390×844, 768×1024, 1366×768 overflow + mobile workflow + S5 offline-after-load)
    - `e2e/keyboard-flow.spec.ts`
    - `e2e/a11y-axe.spec.ts` (0 serious/critical WCAG 2.2 AA violations at 390×844 & 1366×768, dark & light themes, fresh/import/error/export states)
    - `e2e/autosave-recovery.spec.ts`
    - `e2e/export-fidelity.spec.ts`

---

## 3. Mathematical Golden QA Results (`src/test/numerics.test.ts`)

| Case | Input / Scenario | Expected Result & Tolerance | Status |
|---|---|---|---|
| A1 | Linear exact `x=[0..4], y=[1,3,5,7,9]` | `m = 2`, `b = 1`, `R² = 1` (≤ 1e-10 / 1e-12) | PASS |
| A2 | Quadratic exact `x=[-2..2], y=[3,2,3,6,11]` | `a = 1`, `b = 2`, `c = 3`, `R² = 1` (≤ 1e-10 / 1e-12) | PASS |
| A3 | Constant Y (`[7,7,7]`, `[0.1,0.1,0.1]`) | `m ≈ 0`, `b = ȳ`, `R² = null` with `"R² undefined (Y is constant)"` | PASS |
| A4 | All X identical `x=[2,2,2]` | Linear & quadratic refused; no coefficients | PASS |
| A5 | Too few points / distinct X (`1 pt`, `2 distinct`) | Linear & quadratic refused cleanly | PASS |
| A6 | Replicates `x=[0,0,1,1,2,2]` | `m = 2`, `b = 1`, `R² = 1 − 0.06/16.06`, retained | PASS |
| A7 | Large offset linear `1e9 + [0..4]` & `1e6 + 0.1*[0..4]` | `m` rel err ≤ 1e-9, `b` scaled tol, predictions ≤ 1e-12 | PASS |
| A8 | Large offset quadratic `1e5 + [-2..2]` | Predictions ≤ 1e-9, centered `α=1, β=2, γ=3`, sensitivity warning | PASS |
| A9 | Ill-conditioned quadratic (`1e-12` vs `1e-7` deltas) | Refused (`> 1e10`); warning (`1e6 < cond ≤ 1e10`) | PASS |
| A10 | Mixed validity `["1","","abc","3","NaN","0","-2e-3"]` | Keeps rows `0,3,5,6` (`0` preserved), exact exclusion counts | PASS |
| A11 | Huge-scale overflow guard `x=[1e200,2e200,3e200]` | `m = 2` (≤ 1e-12), zero `NaN`/`Infinity` | PASS |
| A12 | Tiny scale `y = 1e-20*(2x+1)` | `m = 2e-20`, `b = 1e-20`, `R² = 1` (not constant Y) | PASS |
| A13 | `n = p` (`2 pts` linear, `3 pts` quadratic) | `R² = 1` with `"n equals the number of parameters"` warning | PASS |
| A14 | `SAMPLE_NOISY.csv` linear fit | `m = 2.00228571428571`, `b = 0.0126666666666667`, `R² = 0.999025440209081`, `SE(m)=0.031268858`, `SE(b)=0.060887354` | PASS |
| A15 | Visual-only error bars (negative/blank/text omitted) | 5 pts fitted, 3 bars omitted, `"unweighted OLS; error bars not used in fit"` | PASS |

---

## 4. Performance & Bundle Evidence (`docs/PERFORMANCE.md`)

- **Initial JS gzip (`dist/assets/index-*.js`):** **152.03 KB** (budget ≤ 250.00 KB — **PASS**)
- **Lazy Plotly chunk (`dist/assets/plotly-*.js`):** 372.57 KB gzip (loaded dynamically + idle prefetched)
- **Import worker (`dist/assets/importWorker-*.js`):** 22.88 KB gzip
- **5,000-point CSV render (Headless Chromium, vector SVG):** **231 ms**
- **5,000-point linear OLS fit re-render:** **153 ms** (target ≤ 1,000 ms — **PASS**)

---

## 5. Screenshots Inspected
- `docs/screenshots/desktop-dark.png` (1366×768)
- `docs/screenshots/desktop-light.png` (1366×768)
- `docs/screenshots/tablet-768.png` (768×1024)
- `docs/screenshots/mobile-390.png` (390×844)

---

## 6. Known Limitations & Unverified Optional Items
- **Known P2 items:**
  - `S3` cross-tab Web Lock (`navigator.locks`) and `S8` `navigator.storage.persist()` are implemented in `src/app/store.ts` / `src/features/projects/storage.ts`, but do not have dedicated automated multi-tab E2E coverage.
  - `REPO_URL` in `src/config/brand.ts` is `null` until the public GitHub repository URL is created; the About modal omits the repository link rather than shipping a dead link.
- **Deferred items (by v1.1 scope freeze):** Bar charts, PDF/print view, service worker offline launch, `scattergl`, display downsampling, weighted/cubic fits, per-point fit exclusions/subranges, X error bars, date axes, secondary Y axis, drag row reordering, deleting referenced columns, right inspector, project library, i18n.

---

## 7. Manual Deployment & GitHub Publishing Instructions

Do not run until **Pending human verification** items are cleared:

1. **Create and push GitHub repository:**
   ```bash
   git remote add origin <YOUR_VERIFIED_GITHUB_REPO_URL>
   git push -u origin main
   ```
   *(Optionally set `REPO_URL` in `src/config/brand.ts` to the real URL and run `npm run verify` before pushing.)*

2. **Deploy static `dist/` to Cloudflare Pages:**
   - Connect the repository in Cloudflare Pages (or upload `dist/` via Wrangler after `npm run build`).
   - **Framework preset:** Vite
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variables:** None
   - **Cloudflare Web Analytics:** Leave **disabled**.

---

## 8. Pending Human Verification (NOT claimed by agent)
1. **Brand / trademark clearance:** Assess commercial overlap with Mitov Software's "PlotLab" before choosing the public GitHub repo name and `*.pages.dev` subdomain.
2. **Cross-browser & real-device testing:** Run `ALL_BROWSERS=1 npx playwright test` after installing Firefox/WebKit binaries (`npx playwright install firefox webkit`), and test on a physical iOS Safari device.
3. **GitHub push & Cloudflare Pages live verification:** Set `REPO_URL` (optional), authorize repository push and Pages deploy, and manually smoke-test the live `*.pages.dev` URL (network panel + headers + sample → fit → export).
