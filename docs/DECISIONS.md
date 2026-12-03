# PlotLab Engineering Decisions Log

## 1. Audited v1.1 Scope & Package Selection (Phase 0)
- **Date:** 2026-12-03
- **Toolchain pins:** Node Active LTS (`24` in `.nvmrc`, `engines.node >= 22.0.0`), TypeScript `5.9.3` (strict + `noUncheckedIndexedAccess`), Vite `8.4.1`, Tailwind CSS `4.3.5` (`@tailwindcss/vite`), ESLint `9.39.5` (pinned to v9 for `eslint-plugin-react-hooks@7.0.1` peer compatibility).
- **Runtime dependencies & licenses (all permissive):**
  - `react` / `react-dom` `19.3.1` (MIT)
  - `zustand` `5.1.0` (MIT)
  - `zod` `4.6.7` (MIT)
  - `idb` `8.0.4` (ISC)
  - `papaparse` `5.7.1` (MIT)
  - `read-excel-file` `9.3.20` (MIT) — selected over stale npm `xlsx` (0.18.5). Inspected `node_modules/read-excel-file/browser/index.d.ts` and `web-worker/index.d.ts`: v9.3.20 exports default `readXlsxFile(input, options): Promise<Sheet[]>` (each `Sheet` contains `{ sheet: string, data: SheetData }`) and `readSheet(input, sheet, options): Promise<SheetData>` rather than `readSheetNames`. Worker code uses these exact v9.3.20 exports.
  - `plotly.js-basic-dist-min` `4.3.1` (MIT) — selected for minimal partial bundle (scatter/bar/pie) and SVG vector export fidelity (`scattergl` explicitly excluded).
  - `lucide-react` `1.86.0` (ISC)
  - `@tanstack/react-virtual` `3.14.31` (MIT) — used for table virtualization above 1,000 rows while keeping semantic `<table>` / ARIA grid semantics.
- **No `unsafe-eval` CSP:** `public/_headers` and Vite preview enforce `script-src 'self'`. Verified in Phase 0 via `e2e/csp-smoke.spec.ts` (`plotly.js-basic-dist-min` 4.3.1 renders SVG under `script-src 'self'` with zero CSP or console errors; no switch to `strict` bundle needed).
- **Vite preview IPv4 bind:** `package.json` uses `vite preview --host 127.0.0.1 --port 4173 --strictPort` so Playwright's `127.0.0.1:4173` health check succeeds reliably on Windows/Node 24.
- **Brand & Repository URL:** Centralized in `src/config/brand.ts`. `REPO_URL` remains `null` until the owner creates and verifies the public repository; UI hides the GitHub link rather than shipping a broken URL.

## 2. Numerical & Schema Refinements
- `src/domain/numerics.ts` computes all linear and quadratic OLS regressions using corrected two-pass means and scale-free centered moments (avoiding `1e200²` overflow), Householder QR for quadratic `[1, t, t²]`, and centered-basis evaluation.
- `src/domain/parsing.ts` implements the strict PRD §4.2 grammar; ESLint `no-restricted-syntax` blocks calling `parseFloat`/`Number.parseFloat` outside `src/domain/parsing.ts`.
- `vite.config.ts` uses Rollup/Rolldown function-form `manualChunks(id)` (required by Vite 8) to isolate `plotly` and `xlsx` into lazy chunks.
