# Plotevia — Engineering Decisions Log

## 1. Architecture & Dependency Decisions

- **Toolchain pins:** Node Active LTS (`24` in `.nvmrc`, `engines.node >= 22.0.0`), TypeScript `5.9.3` (strict mode + `noUncheckedIndexedAccess`), Vite `8.4.1`, Tailwind CSS `4.3.5` (`@tailwindcss/vite`), ESLint `9.39.5` (pinned to v9 for `eslint-plugin-react-hooks@7.0.1` peer compatibility).
- **Permissive runtime dependencies & build-time notices:** All 18 direct and transitive runtime dependencies use permissive open-source licenses (MIT, ISC, BlueOak-1.0.0). [`scripts/generate-notices.mjs`](../scripts/generate-notices.mjs) collects the full runtime dependency tree during `vite build` (`closeBundle`) and writes `/LICENSE.txt` and `/THIRD_PARTY_NOTICES.txt` into `dist/`.
- **XLSX parser (`read-excel-file` + bounded ZIP inspector):** Selected `read-excel-file` (`9.3.20`, MIT) over stale npm `xlsx`. [`src/features/import/xlsxSafe.ts`](../src/features/import/xlsxSafe.ts) pre-validates ZIP directories against a `500`-entry limit and `50 MiB` streaming `DecompressionStream('deflate-raw')` budget, parses only the requested sheet lazily, and overlays `<c t="e">` formula error tokens (`#DIV/0!`, etc.) for accurate row diagnostics.
- **Plot engine (`plotly.js-basic-dist-min`):** Selected `4.3.1` (MIT) loaded via dynamic `import()` (`372.58 KB` gzip lazy chunk) with SVG `scatter` traces (`scattergl` excluded) to preserve vector SVG exports.
- **Strict CSP without `unsafe-eval`:** [`public/_headers`](../public/_headers) and Vite preview enforce `script-src 'self'`. Zod is configured with `z.config({ jitless: true })` in [`src/domain/project.ts`](../src/domain/project.ts) and [`src/main.tsx`](../src/main.tsx) to avoid `new Function` JIT probes under Firefox CSP.
- **Vite preview IPv4 bind:** [`package.json`](../package.json) binds `vite preview --host 127.0.0.1 --port 4173 --strictPort` for reliable Playwright readiness checks on Windows and Linux.
- **Repository URL configuration:** [`src/config/brand.ts`](../src/config/brand.ts) centralizes `REPO_URL` (`https://github.com/wasifibnharun/plotevia`) surfaced cleanly in [`InfoModal.tsx`](../src/components/InfoModal.tsx).

---

## 2. Numerical & Parsing Integrity

- **Scale-safe OLS regression:** [`src/domain/numerics.ts`](../src/domain/numerics.ts) computes linear OLS via centered two-pass means (`correctedMean`, `safeScaleConvert`) and quadratic OLS via Householder QR on scaled `t = (x - x̄)/sx` without normal-equation (`XᵀX`) squaring, returning explicit `numeric-range` errors on extreme overflow/underflow rather than `NaN`/`Infinity`.
- **Strict cell grammar:** [`src/domain/parsing.ts`](../src/domain/parsing.ts) implements the grammar documented in [`SCIENTIFIC_METHODOLOGY.md`](./SCIENTIFIC_METHODOLOGY.md); ESLint `no-restricted-syntax` blocks calling `parseFloat` or `Number.parseFloat` anywhere else.
- **Chunk splitting:** [`vite.config.ts`](../vite.config.ts) uses Rollup/Rolldown function-form `manualChunks(id)` to isolate `plotly` and `xlsx` into lazy chunks, keeping the initial bundle under `250 KB` gzip.

---

## 3. PlotLab → Plotevia Rebrand & Schema-v1 Compatibility Contract

- **Public brand:** Renamed to **Plotevia** (`Scientific graphing, beautifully simple.`) across [`src/config/brand.ts`](../src/config/brand.ts), [`index.html`](../index.html), vector/raster icons, UI modals/banners, TXT summary exports, and [`package.json`](../package.json).
- **Schema & IndexedDB continuity:** Retained `schemaVersion: 1`, discriminator `app: "plotlab"`, IndexedDB database `plotlab` (`workspace` object store, `current` and `previous` keys), Web Lock `plotlab-autosave`, BroadcastChannel `plotlab-tabs`, and UI theme key `plotlab-ui-theme` unchanged so legacy `.plotlab.json` exports and existing browser workspaces open with zero data loss or migration.
- **File extension policy:** New project saves download as `.plotevia.json`; project Open accepts `.json`, `.plotevia.json`, and `.plotlab.json`.
- **Persistence concurrency:** IndexedDB writes serialize through a FIFO queue in [`src/features/projects/storage.ts`](../src/features/projects/storage.ts), and workspace replacements in [`src/app/store.ts`](../src/app/store.ts) transition `autosaveStatus` to `'saving'` synchronously before snapshotting `previous` so UI status and reload recovery remain race-free.

---

*Related docs:* [`ARCHITECTURE.md`](./ARCHITECTURE.md) · [`SCIENTIFIC_METHODOLOGY.md`](./SCIENTIFIC_METHODOLOGY.md) · [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) · [`TESTING.md`](./TESTING.md)
