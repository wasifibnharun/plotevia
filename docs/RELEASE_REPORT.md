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
| Phase E–F (Rebrand) | Secrets/path/identifier audit, updated `README.md`, `docs/REBRAND_REPORT.md`, `docs/RELEASE_REPORT.md`, `TASKS.md`, final verification | *(Phase E/F commit)* |

---

## 2. Verification Evidence Summary

- **`npm run verify`** (`lint` + `typecheck` + `vitest run` + `vite build` + `dist/_headers` audit):
  - ESLint: 0 errors, 0 warnings (`no-eval`, `no-implied-eval`, `no-new-func`, and `parseFloat` restriction outside `src/domain/parsing.ts` enforced)
  - TypeScript strict (`tsc --noEmit`): 0 errors
  - Vitest: **8 test files, 39 tests passing** (35 original + 4 backward-compatibility/branding tests)
  - Production build: `dist/_headers` verified present with `script-src 'self'` and zero `unsafe-eval`; zero `dist/404.html`
- **`npm run test:e2e`** (Playwright Chromium against `vite preview` serving production CSP headers + network guard):
  - **15 / 15 tests passing** across 9 named specs:
    - `e2e/journey-a.spec.ts`
    - `e2e/journey-b.spec.ts`
    - `e2e/journey-c.spec.ts`
    - `e2e/journey-d-mobile.spec.ts` (390×844, 768×1024, 1366×768 overflow + mobile workflow + S5 offline-after-load)
    - `e2e/keyboard-flow.spec.ts`
    - `e2e/a11y-axe.spec.ts` (0 serious/critical WCAG 2.2 AA violations at 390×844 & 1366×768, dark & light themes, fresh/import/error/export states)
    - `e2e/autosave-recovery.spec.ts`
    - `e2e/export-fidelity.spec.ts` (IHDR `1800×1200` PNG, >24 MP rejected, 120-char wrapped SVG, CSV/JSON/TXT)
    - `e2e/rebrand-compatibility.spec.ts` (legacy `.plotlab.json` open -> edit -> `.plotevia.json` roundtrip, seeded legacy IndexedDB `plotlab` `current`/`previous` recovery, Plotevia UI/metadata/modals audit)
- **Cross-browser Playwright local run (`ALL_BROWSERS=1`):**
  - **WebKit:** **13 / 15 passed** (all 3 `rebrand-compatibility` tests passed; `journey-b` and mobile `a11y-axe` failed on CSV input with `"Failed to load resource"`).
  - **Firefox:** **0 / 15 passed** under `fixtures.ts` console/header assertions (Firefox logs vendor init `eval` CSP console notice on `script-src 'self'` and cached reload header check).

---

## 3. Mathematical Golden QA & Backward Compatibility (`src/test/numerics.test.ts` + `src/test/compatibility.test.ts`)

All 15 QA §A numerical golden cases plus all 4 legacy compatibility tests pass cleanly after the rebrand (`fitLinearOLS`, `fitQuadraticOLS`, full IEEE-754 float roundtrip `0.123456789012345`, symmetric/asymmetric error bars, `schemaVersion: 1`, `app: "plotlab"`, `.plotlab.json` + `.plotevia.json` open/save, and `Plotevia Analysis Summary` exports).

---

## 4. Performance & Bundle Evidence (`docs/PERFORMANCE.md`)

- **Initial JS gzip (`dist/assets/index-*.js`):** **152.15 KB** (budget ≤ 250.00 KB, baseline 152.03 KB — **PASS**)
- **Lazy Plotly chunk (`dist/assets/plotly-*.js`):** 372.57 KB gzip
- **Import worker (`dist/assets/importWorker-*.js`):** 22.88 KB gzip
- **5,000-point CSV render (Headless Chromium, vector SVG):** **246 ms** (baseline 231 ms)
- **5,000-point linear OLS fit re-render:** **187 ms** (baseline 153 ms, target ≤ 1,000 ms — **PASS**)

---

## 5. Screenshots Inspected
- `docs/screenshots/desktop-dark.png` (1366×768)
- `docs/screenshots/desktop-light.png` (1366×768)
- `docs/screenshots/tablet-768.png` (768×1024)
- `docs/screenshots/mobile-390.png` (390×844)
- `public/apple-touch-icon.png` (180×180) and `public/og-card.png` (1200×630)

---

## 6. Known Limitations & Pending Human Verification
1. **Cross-browser E2E & Real iOS Safari:** Resolving the Firefox vendor-CSP console notice and WebKit file-input/worker issue (`2/15` failing in WebKit, `0/15` in Firefox), plus testing on physical iOS Safari, remains pending.
2. **Pre-existing core audit items (`docs/PRELAUNCH_AUDIT.md`):** An untracked pre-launch audit note in the workspace identifies pre-existing numerical/schema/persistence edge cases outside the Plotevia rebrand scope (extreme `1e155` scaling overflow, >25 MiB save ceiling asymmetry, paused-tab `previous` snapshot write, partial invalid asymmetric error-bar drawing) that should be reviewed by the owner before wider promotion.
3. **GitHub rename, `REPO_URL` & Cloudflare Pages live check:** Follow `docs/REBRAND_REPORT.md` §5 (`wasifibnharun/plot-lab` → `wasifibnharun/plotevia`, `REPO_URL` update, `npm run verify`, and Cloudflare Pages live smoke test).
