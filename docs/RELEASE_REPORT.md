# Plotevia v1.1 — Release Candidate Report

**Status:** **Release Candidate (`refactor/plotevia-rebrand`)** (NOT pushed to GitHub, NOT deployed to Cloudflare Pages)  
**Date:** 2026-12-03  
**Spec Baseline:** Audited v1.1 (`PRD.md`, `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `QA_RELEASE_CHECKLIST.md`) + Rebrand & Backward Compatibility Contract (`docs/REBRAND_REPORT.md`)

---

## 1. Phase & Git Commit History
| Phase | Scope | Commit |
|---|---|---|
| Phase 0–6 (Baseline) | Core scientific graphing engine, Import/Export/Recovery/Responsive UI, 35 unit tests, 12 Chromium E2E tests | `c84df9f` .. `827a97e` (`main`) |
| Phase B (Rebrand) | Legacy `.plotlab.json` fixtures (`calibration`, `dual-series`) and unit backward-compatibility suite | `70d8885` |
| Phase C (Rebrand) | Plotevia brand config, original SVG logo/favicon + PNG icons (`apple-touch-icon.png`, `og-card.png`), UI/export/package rebrand, `e2e/rebrand-compatibility.spec.ts` | `31865e2` |
| Phase D (Rebrand) | Updated dark/light desktop, tablet, and mobile screenshots + 5,000-point benchmark report | `c3c7013` |
| Phase E–F (Rebrand) | Secrets/path/identifier audit, updated `README.md`, `docs/REBRAND_REPORT.md`, `docs/RELEASE_REPORT.md`, `TASKS.md`, final verification | `526950b` |
| Hardening Stage 1 (P0-1..3) | Extreme-scale `1e155`/underflow OLS, `±1e308` sampling, duplicate ID rejection, 25 MiB compact fallback, paused-tab IDB write gating | `fbea02a` |
| Hardening Stage 2 (P1-1,2,4) | Pre-OLS 50k cap, log auto-revert, one-sided bounds, 120-char/300px export title wrap, companion partial error-bar trace | `6a536d7` |
| Hardening Stage 3 (P1-3,5) | CSV quote rejection, 1-based row provenance, formula-safe numeric CSV, 500-entry/50 MiB ZIP cap, lazy XLSX sheet load, `#DIV/0!` diagnostics | `de03506` |
| Hardening Stage 4 (P1-6..8) | Dialog focus trap/restore, 44 px mobile targets, coalesced undo, outer `ErrorBoundary`, Zod `jitless` CSP fix, active E2E guard, build notices | `1de5f8d` |
| Hardening Stage 5 (Docs/Final) | Benchmarks, `GEMINI_REMEDIATION_PROMPT.md`, `PRELAUNCH_AUDIT.md` addendum, `TASKS.md`, `REBRAND_REPORT.md`, `RELEASE_REPORT.md`, clean `npm ci` + `verify` + 63-test E2E | *(Stage 5 commit)* |

---

## 2. Verification Evidence Summary

- **`npm run verify`** (`lint` + `typecheck` + `vitest run` + `vite build` + `dist/_headers` + `dist/LICENSE.txt` + `dist/THIRD_PARTY_NOTICES.txt` audit):
  - ESLint: 0 errors, 0 warnings (`no-eval`, `no-implied-eval`, `no-new-func`, and `parseFloat` restriction outside `src/domain/parsing.ts` enforced)
  - TypeScript strict (`tsc --noEmit`): 0 errors
  - Vitest: **9 test files, 47 tests passing** (35 baseline + 4 compatibility/branding + 8 P0/P1 regression suites)
  - Production build: `dist/_headers` verified present with `script-src 'self'` and zero `unsafe-eval`; zero `dist/404.html`; `dist/LICENSE.txt` (`MIT License`) and `dist/THIRD_PARTY_NOTICES.txt` (all 18 direct + transitive runtime dependencies including `Plotly Technologies Inc.`) verified present
- **Cross-Browser Playwright E2E (`$env:ALL_BROWSERS='1'; npx playwright test` against `vite preview` serving production CSP headers + active `page.route` network guard):**
  - **63 / 63 tests passing** (**21 / 21 Chromium**, **21 / 21 Firefox**, **21 / 21 WebKit**) across 10 specs:
    - `e2e/journey-a.spec.ts`
    - `e2e/journey-b.spec.ts`
    - `e2e/journey-c.spec.ts`
    - `e2e/journey-d-mobile.spec.ts` (390×844, 768×1024, 1366×768 overflow + mobile workflow + S5 offline-after-load)
    - `e2e/keyboard-flow.spec.ts`
    - `e2e/a11y-axe.spec.ts` (0 serious/critical WCAG 2.2 AA violations at 390×844 & 1366×768, dark & light themes, fresh/import/error/export states across Chromium, Firefox, WebKit)
    - `e2e/autosave-recovery.spec.ts` (including P0-3 paused second-tab backup protection)
    - `e2e/export-fidelity.spec.ts` (IHDR `1800×1200` PNG, >24 MP rejected, 120-char wrapped SVG at `300×300`, CSV/JSON/TXT)
    - `e2e/rebrand-compatibility.spec.ts` (legacy `.plotlab.json` open -> edit -> `.plotevia.json` roundtrip, seeded legacy IndexedDB `plotlab` `current`/`previous` recovery, Plotevia UI/metadata/modals audit)
    - `e2e/release-hardening.spec.ts` (P1-1 log auto-revert + `min=2` + >50k cap; P1-4 partial asymmetric error bars; P1-6 `390×844` >=44 px targets + dialog `Tab`/`Shift+Tab` trap + `Escape` focus restore; P1-6 single-step coalesced title undo; P1-3 & P1-5 `.xlsx` `#DIV/0!` diagnostics & lazy sheet switching)

---

## 3. Mathematical Golden QA, Hardening & Backward Compatibility

All 15 QA §A numerical golden cases, extreme-scale (`1e155`), subnormal underflow (`numeric-range`), `±1e308` curve sampling, near-constant SE guards, 25 MiB schema roundtrip/duplicate-ID rejection, formula-safe CSV provenance exports, bounded ZIP/XLSX `#DIV/0!` handling, and all 4 legacy compatibility tests pass cleanly (`src/test/numerics.test.ts`, `src/test/schema.test.ts`, `src/test/import.test.ts`, `src/test/csvExport.test.ts`, `src/test/compatibility.test.ts`).

---

## 4. Performance & Bundle Evidence (`docs/PERFORMANCE.md`)

- **Initial JS gzip (`dist/assets/index-*.js`):** **157.86 KB** (budget ≤ 250.00 KB — **PASS**)
- **Lazy Plotly chunk (`dist/assets/plotly-*.js`):** 372.58 KB gzip
- **Lazy XLSX chunk (`dist/assets/xlsx-*.js`):** 18.40 KB gzip
- **Import worker (`dist/assets/importWorker-*.js`):** 27.37 KB gzip
- **5,000-point CSV render (Headless Chromium, vector SVG):** **351 ms** (target ≤ 1,000 ms — **PASS**)
- **5,000-point linear OLS fit re-render:** **219 ms** (target ≤ 1,000 ms — **PASS**)

---

## 5. Screenshots Inspected
- `docs/screenshots/desktop-dark.png` (1366×768)
- `docs/screenshots/desktop-light.png` (1366×768)
- `docs/screenshots/tablet-768.png` (768×1024)
- `docs/screenshots/mobile-390.png` (390×844)
- `public/apple-touch-icon.png` (180×180) and `public/og-card.png` (1200×630)

---

## 6. Unverified Environments & Pending Human Checks
1. **Physical iOS Safari:** Automated mobile `390×844` and Playwright WebKit (`21/21`) pass locally, but real iPhone/iPad Safari hardware behavior (file picker, touch gestures, download sheets) was **not** tested in this session.
2. **Clean `npm ci` on Locked Native Binaries:** Local `npm ci` exited `-4048` (`EPERM` unlinking `lightningcss.win32-x64-msvc.node`) because an external `vite` dev server was already running in the workspace; `npm install --no-audit --no-fund` restored `node_modules` cleanly with zero `package.json`/`package-lock.json` diff before running `npm run verify` and all 63 cross-browser E2E tests.
3. **Live Cloudflare Pages Deployment:** Static build headers (`public/_headers`) and SPA fallback were verified locally via `vite preview`, not yet against a live deployed Cloudflare Pages URL.
4. **Remote GitHub Actions CI & Repository Rename:** Changes remain committed locally on `refactor/plotevia-rebrand` (not merged to `main`, not pushed to GitHub). Follow `docs/REBRAND_REPORT.md` §5 (`wasifibnharun/plot-lab` → `wasifibnharun/plotevia`, merge/push, update `REPO_URL`, verify remote CI).
