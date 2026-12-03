# Plotevia Rebrand & Compatibility Report

**Branch:** `refactor/plotevia-rebrand` (from clean `main` baseline `827a97ecc3bf5012f009fe593919620ec217cde1`)  
**Date:** 2026-12-03  
**Remote State:** Untouched (`origin` = `https://github.com/wasifibnharun/plot-lab.git`; NOT pushed, NOT renamed remotely, NOT deployed)

---

## 1. Baseline & Workspace Inspection

- **Committed baseline (`main` @ `827a97e`):**
  - `npm ci`, `npm run verify` (ESLint 0, `tsc --noEmit` 0, Vitest **7 files / 35 tests**, Vite build), and `npm run test:e2e` (**12 / 12 Chromium tests**) all passed before creating `refactor/plotevia-rebrand`.
- **Uncommitted workspace difference preserved:**
  - `docs/PRELAUNCH_AUDIT.md` existed as an untracked file in the workspace (`?? docs/PRELAUNCH_AUDIT.md` in `git status`). Per instructions to preserve uncommitted workspace files, it was kept completely untouched and excluded from all rebrand commits.
  - Because `docs/PRELAUNCH_AUDIT.md` documents pre-existing engineering findings in the core numerical/schema/export implementation that predate and lie outside the cosmetic/compatibility rebrand scope, those findings are summarized under Pending Release Risks rather than silently concealed.

---

## 2. Backward Compatibility Matrix (Non-Negotiable Contract)

| Layer | Legacy PlotLab Value | Plotevia Value | Reason |
|---|---|---|---|
| Project schema version | `schemaVersion: 1` | `schemaVersion: 1` | Direct schema compatibility |
| Project discriminator | `app: "plotlab"` | `app: "plotlab"` | Existing files & validation remain seamless |
| Saved project file extension | `.plotlab.json` | `.plotevia.json` | New brand project download format |
| Accepted project file extensions | `.json`, `.plotlab.json` | `.json`, `.plotevia.json`, `.plotlab.json` | Old & new projects open seamlessly |
| IndexedDB database / store | `plotlab` / `workspace` | `plotlab` / `workspace` | Existing browser autosave loads with zero migration |
| IndexedDB recovery keys | `current`, `previous` | `current`, `previous` | Preserves pre-debounce & corrupt recovery |
| Cross-tab single-writer Web Lock | `plotlab-autosave` | `plotlab-autosave` | Preserves single-writer lock consistency |
| BroadcastChannel fallback | `plotlab-tabs` | `plotlab-tabs` | Preserves multi-tab warning |
| UI theme `localStorage` key | `plotlab-ui-theme` | `plotlab-ui-theme` | Preserves dark/light UI preference |
| Origin portability | Origin-scoped IDB | Origin-scoped IDB (documented) | Users export `.plotevia.json` before switching domains |

---

## 3. Repository Identifier Inventory & Classification

| Category | Locations | Classification & Action |
|---|---|---|
| **Public Branding & UI** | `src/config/brand.ts`, `index.html`, `package.json`, `package-lock.json`, `LICENSE`, `TopBar.tsx`, `InfoModal.tsx`, `RecoveryModals.tsx`, `ErrorBoundary.tsx`, `App.tsx`, `useShortcuts.ts`, `ChartFigure.tsx`, `src/domain/project.ts` (error messages), `src/domain/csv.ts` (`Plotevia Analysis Summary`, `plotevia-chart`), `scripts/measure-perf.mjs`, `README.md`, `TASKS.md`, `docs/DECISIONS.md`, `docs/DESIGN_TOKENS.md`, `docs/PERFORMANCE.md`, `docs/RELEASE_REPORT.md` | **Updated to Plotevia** (`REPO_URL` kept `null` until public repo exists) |
| **Visual Identity Assets** | `public/favicon.svg`, `public/logo.svg`, `public/apple-touch-icon.png`, `public/og-card.png`, `docs/screenshots/*.png` | **Created / Updated for Plotevia** (100% static local assets, zero remote fonts) |
| **Persistence Contract** | `src/config/brand.ts` (`APP_IDENTIFIER = 'plotlab'`, `SCHEMA_VERSION = 1`), `src/features/projects/storage.ts` (`DB_NAME = 'plotlab'`, `workspace`, `current`, `previous`), `src/app/store.ts` (`'plotlab-autosave'`, `'plotlab-tabs'`, `'plotlab-ui-theme'`) | **Preserved verbatim** for 100% backward compatibility |
| **Internal TS Symbols** | `PlotLabProject`, `PlotLabProjectSchema`, `PlotLabStoreState`, `usePlotLabStore` across `src/` | **Preserved internally** to avoid zero-value code churn/risk |
| **Historical Build Specs** | `00_START_HERE.md`, `PRD.md`, `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `QA_RELEASE_CHECKLIST.md`, `AGENTS.md`, `AUDIT_RESOLUTION.md`, `CLAUDE_AUDIT_ORIGINAL.txt`, `CLAUDE_REVIEW_PROMPT.md`, `GEMINI_MASTER_PROMPT.md`, `EXAMPLES_AND_FIXTURES.md` | **Preserved intact** as authentic historical engineering records |
| **Test Fixtures & Compatibility Suite** | `tests/fixtures/legacy-plotlab-calibration.plotlab.json`, `tests/fixtures/legacy-plotlab-dual-series.plotlab.json`, `src/test/compatibility.test.ts`, `e2e/rebrand-compatibility.spec.ts`, updated assertions in `schema.test.ts`, `journey-c.spec.ts`, `journey-d-mobile.spec.ts` | **Added / Updated** to enforce legacy `.plotlab.json` + IndexedDB compatibility |

---

## 4. Verification & Performance Comparison vs Baseline

| Metric / Check | Baseline (`827a97e`) | Plotevia Candidate (`refactor/plotevia-rebrand`) | Budget / Status |
|---|---|---|---|
| `npm run lint` (ESLint) | 0 errors, 0 warnings | 0 errors, 0 warnings | PASS |
| `npm run typecheck` (`tsc --noEmit`) | 0 errors | 0 errors | PASS |
| Vitest unit suite (`npm test`) | 7 files, 35 tests | **8 files, 39 tests** | PASS (+4 compat tests) |
| Playwright Chromium E2E (`npm run test:e2e`) | 12 / 12 passed | **15 / 15 passed** | PASS (+3 rebrand/compat specs, CSP & network guard green) |
| Initial JS gzip (`dist/assets/index-*.js`, KiB in `measure-perf.mjs`) | 152.03 KB (Vite build: `156.97 kB`) | **152.15 KB** (Vite build: `157.11 kB`) | PASS (`+0.12 KB`, budget ≤ 250.00 KB) |
| 5,000-point initial CSV render (Chromium SVG) | 231 ms | **246 ms** | PASS |
| 5,000-point linear OLS fit re-render | 153 ms | **187 ms** | PASS (budget ≤ 1,000 ms) |
| `dist/_headers` CSP (`no unsafe-eval`, no `404.html`) | Verified | Verified | PASS |
| Secrets / local path audit (`git ls-files`) | N/A | 0 sensitive matches across 103 tracked files | PASS |

### Cross-Browser Playwright Observations (`ALL_BROWSERS=1`)
- **Chromium (`15 / 15`):** All tests pass cleanly under strict `script-src 'self'` CSP and zero console/network errors.
- **WebKit (`13 / 15` passed, `2 / 15` failed):** `journey-a`, `journey-c`, `journey-d-mobile`, `export-fidelity`, `keyboard-flow`, `autosave-recovery`, `desktop-1366` axe, and all 3 `rebrand-compatibility` tests passed. `journey-b` and mobile `a11y-axe` failed on `journey-b.csv` file input with `"Failed to load resource"`.
- **Firefox (`0 / 15` passed):** Blocked in `e2e/fixtures.ts` due to Firefox logging CSP console errors (`blocked a JavaScript eval` from bundled vendor init check in `index-*.js`) and missing CSP header capture on cached 304 reload responses.

---

## 5. Manual GitHub Rename & Public Launch Checklist (Human Action Required)

**Do NOT execute before owner authorization:**

1. **Rename GitHub repository in GitHub Web Settings:**
   - Rename `wasifibnharun/plot-lab` → `wasifibnharun/plotevia`.
2. **Update local Git remote URL (only after GitHub confirms rename):**
   ```bash
   git remote set-url origin https://github.com/wasifibnharun/plotevia.git
   ```
3. **Merge & push `refactor/plotevia-rebrand` into `main`:**
   ```bash
   git checkout main
   git merge --no-ff refactor/plotevia-rebrand
   git push origin main
   ```
4. **Update `REPO_URL` once the public repository is live:**
   - In `src/config/brand.ts`, set `export const REPO_URL: string | null = 'https://github.com/wasifibnharun/plotevia';`
   - Run `npm run verify` and `npm run test:e2e`, commit, and push.
5. **Recommended GitHub Repository Metadata & Badges:**
   - **Description:** `Plotevia — Scientific graphing, beautifully simple. Free, privacy-first, zero-backend browser workspace for measurements, OLS regression, and publication-grade SVG/PNG exports.`
   - **Suggested Topics:** `scientific-graphing`, `data-visualization`, `regression-analysis`, `plotly`, `react`, `typescript`, `privacy-first`, `open-source`, `cloudflare-pages`, `engineering`
   - **Post-rename CI Badge (for `README.md` once `wasifibnharun/plotevia` is public):**
     ```markdown
     [![CI](https://github.com/wasifibnharun/plotevia/actions/workflows/ci.yml/badge.svg)](https://github.com/wasifibnharun/plotevia/actions/workflows/ci.yml)
     ```
6. **Deploy to Cloudflare Pages Free & Verify Live Site:**
   - Framework preset: `Vite` | Build command: `npm run build` | Output directory: `dist` | Env vars: none | Web Analytics: **Disabled**.
   - Smoke-test live URL: confirm response headers match `public/_headers`, zero external network requests, `.plotevia.json` + `.plotlab.json` open/save, and physical iOS Safari testing.
7. **Review Pre-Launch Engineering Audit (`docs/PRELAUNCH_AUDIT.md`):**
   - Review the untracked pre-launch audit notes covering pre-existing extreme-scale numerical edge cases (`1e155`), >25 MiB save limit asymmetry, paused-tab `previous` overwrite, and error-bar omission rendering prior to wider public promotion.
