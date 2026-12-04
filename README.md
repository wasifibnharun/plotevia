# Plotevia — Scientific Graphing, Beautifully Simple

[![CI](https://github.com/wasifibnharun/plotevia/actions/workflows/ci.yml/badge.svg)](https://github.com/wasifibnharun/plotevia/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Architecture: Zero-Backend Static SPA](https://img.shields.io/badge/Architecture-Zero--Backend%20Static%20SPA-0ea5e9.svg)](#privacy--local-processing)
[![Security: Strict CSP (No unsafe-eval)](https://img.shields.io/badge/CSP-No%20unsafe--eval-16a34a.svg)](public/_headers)

**Live Web App:** [https://plotevia.pages.dev/](https://plotevia.pages.dev/) · **Source Repository:** [https://github.com/wasifibnharun/plotevia](https://github.com/wasifibnharun/plotevia)

**Plotevia** is a free, open-source, zero-account, privacy-first browser scientific graphing workspace for turning experimental measurements into clean XY charts, numerically stable OLS regressions, and report-grade exports—without leaving your browser.

---

## Screenshots

| Dark UI (Desktop 1366×768) | Light UI (Desktop 1366×768) |
|---|---|
| ![Plotevia dark workspace](docs/screenshots/desktop-dark.png) | ![Plotevia light workspace](docs/screenshots/desktop-light.png) |

| Tablet (768×1024) | Mobile (390×844) |
|---|---|
| ![Plotevia tablet layout](docs/screenshots/tablet-768.png) | ![Plotevia mobile layout](docs/screenshots/mobile-390.png) |

---

## Key Capabilities (v1.1)

- **Instant starter workspace:** Loads a plotted load-cell calibration dataset immediately with zero sign-up wall, plus quick switching between bundled `calibration`, `spring` (quadratic), and `iv-noisy` (uncertainty bars) datasets.
- **Guided CSV, clipboard & XLSX import:** Supports comma/semicolon/tab delimiters, UTF-8 / UTF-16 BOM / Windows-1252 decoding, lazy single-sheet `.xlsx` parsing with ZIP-bomb bounds (`≤ 500` entries / `≤ 50 MiB` expanded) and `<c t="e">` (`#DIV/0!`) error preservation, header-row detection, `.`/`,` decimal mode, and X/Y/error-bar column mapping.
- **Strict parsing & full provenance:** Raw cells and parsed finite numbers remain separate (`empty`, `non-numeric`, `non-finite`, `separator-ambiguous`, `out-of-range`, `underflow`, `date-unsupported`, `boolean`), valid replicate `X` values are retained, and 1-based original row numbers survive table edits and X-sorting.
- **Accessible ARIA data grid:** Arrow-key grid navigation, inline cell editing, row virtualization above 1,000 rows, add/delete row, append/rename column, undoable Sort by X, and 100-step undo/redo with coalesced typing history.
- **Publication-focused graph studio:** 1–10 series, scatter & line+markers, axis labels/units, one-sided or paired manual bounds, linear/log domain validation, 3 chart presets (`Lab Paper`, `Modern Dark`, `Presentation`), synchronized zoom/pan state, and symmetric/asymmetric visual Y error bars.
- **Numerically stable OLS regression:** Corrected two-pass linear OLS and scaled Householder-QR quadratic OLS with conditioning diagnostics, centered-basis evaluation on large offsets, scale-safe `numeric-range` detection, constant-Y `R² = undefined` handling, unweighted OLS standard errors, unit propagation, optional chart annotation, and one-click copy.
- **Preview-matched exports & local recovery:** Dedicated export previews at Report (`900×600`), Slide (`1280×720`), Square (`800×800`), and Custom (`300–4000 px`) sizes; vector **SVG**, **1×/2×/3× PNG** (capped at `8192 px`/side and `24 MP`), formula-safe **CSV**, **JSON/TXT** summaries, portable `.plotevia.json` files (full `.plotlab.json` compatibility), and FIFO-synchronized IndexedDB `current`/`previous` autosave recovery with multi-tab single-writer locking.

---

## 30-Second Quick Start

1. Open **[https://plotevia.pages.dev/](https://plotevia.pages.dev/)** — the **Load-cell calibration** dataset renders immediately.
2. In the **Fit** panel, select **Linear** to inspect `y = 2x + 1` (`m = 2 mV/g`, `b = 1 mV`, `R² = 1`) and copy the equation.
3. Click **Import** to upload CSV/XLSX data or paste spreadsheet columns and inspect valid vs excluded rows.
4. Click **Export** to preview at Report `900×600`, then download vector **SVG**, **2× PNG** (`1800×1200 px`), or formula-safe long **CSV**.

---

## Privacy, Compatibility & Known Limitations

### Local-Only Processing
Plotevia runs entirely in your browser. Files you open or paste, and your projects, stay on your device and are never uploaded. Autosave uses your browser's IndexedDB storage on this device only. Static assets are served by Cloudflare Pages (which logs standard HTTP request metadata like any web host), and Plotevia adds zero analytics, cookies, or trackers.

> **Cross-device portability:** Browser IndexedDB autosave is origin-scoped. Always use **Save** (`Ctrl/Cmd + S`) to download a portable `.plotevia.json` project before moving between browsers or devices. Both `.plotevia.json` and legacy `.plotlab.json` (`schemaVersion: 1`, `app: "plotlab"`) files open seamlessly.

### Scientific Methodology & Limitations
- **Unweighted OLS only:** Fits minimize vertical squared residuals on valid full-precision `(X, Y)` pairs. Y error bars are visual uncertainties only and do **not** weight fits. Weighted/cubic/nonlinear fits are out of scope for v1.
- **Constant Y:** When `Y` has zero variance within numerical tolerance, slope/intercept are reported and `R²` is reported explicitly as `undefined (Y is constant)` rather than `NaN`.
- **No unit conversion or date axes:** Axis units propagate symbolically (`yUnit/xUnit`, `yUnit/xUnit²`, `yUnit`) without automatic scaling; XLSX dates are excluded as `date-unsupported`.
- **No hidden downsampling:** All valid points up to explicit limits (`CSV/XLSX ≤ 10 MiB`, `paste ≤ 5 MiB`, project JSON `≤ 25 MiB`, `100,000 × 200` table, `50,000` plotted points) are rendered as full SVG traces.
- **Document embedding:** Dedicated PDF output is deferred; insert exported **SVG** or **PNG** figures directly into Word, LaTeX, Typst, or Google Docs.

---

## Documentation Index

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Static boundary, strict CSP, module map, schema v1 contract, resource caps, persistence lifecycle
- [`docs/SCIENTIFIC_METHODOLOGY.md`](docs/SCIENTIFIC_METHODOLOGY.md) — Strict cell grammar, exclusion codes, OLS conditioning, error bars, sample datasets
- [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) & [`docs/DESIGN_TOKENS.md`](docs/DESIGN_TOKENS.md) — Layout breakpoints, WCAG 2.2 AA contrast verification, keyboard/modal contracts
- [`docs/TESTING.md`](docs/TESTING.md) — 15 mathematical golden tests, unit suites, Playwright E2E/axe/network-guard checks
- [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) — Bundle size breakdown and 5,000-point render benchmarks
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — Architecture & compatibility decision records
- [`CHANGELOG.md`](CHANGELOG.md) — Release history

---

## Local Development & Verification

Prerequisites: Node.js Active LTS (`24` in [`.nvmrc`](.nvmrc), `engines >= 22.0.0`).

```bash
npm ci
npm run dev        # Start local Vite dev server
npm run verify     # ESLint, TypeScript strict check, Vitest unit suite (51 tests), production build + header/notice checks
npm run test:e2e   # Chromium Playwright E2E + axe accessibility + strict CSP & network-abort guard
```

To run the full cross-browser suite (Chromium + Firefox + WebKit, after `npx playwright install firefox webkit`):

**Bash / macOS / Linux:**

```bash
ALL_BROWSERS=1 npx playwright test
```

**Windows PowerShell:**

```powershell
$env:ALL_BROWSERS='1'; npx playwright test
```

To re-run bundle size & 5,000-point rendering benchmarks and regenerate screenshots:

```bash
node scripts/measure-perf.mjs
```

---

## Static Deployment (Cloudflare Pages)

Plotevia builds to a self-contained static bundle in `dist/` with strict CSP headers in [`public/_headers`](public/_headers) and no root `404.html` so Cloudflare Pages SPA routing works natively.

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Environment variables:** None required
- **Analytics:** Keep Cloudflare Web Analytics disabled to preserve the zero-tracker guarantee

---

## Contributing & Reporting Issues

Contributions, numerical bug reports, and accessibility improvements are welcome!

- **Engineering rules & architecture:** Read [`AGENTS.md`](AGENTS.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), and [`docs/SCIENTIFIC_METHODOLOGY.md`](docs/SCIENTIFIC_METHODOLOGY.md) before modifying parsers, numerical solvers, or persistence code.
- **Required checks before opening a PR:** Ensure `npm run verify` and `npm run test:e2e` pass cleanly with zero console errors or weakened assertions.
- **Reporting bugs or numerical edge cases:** Open an issue on [GitHub Issues](https://github.com/wasifibnharun/plotevia/issues) with minimal tabular sample inputs (no sensitive data), expected vs observed values, and browser version.

---

## License & Attribution

Licensed under the [MIT License](LICENSE). Built with open-source libraries including React, Vite, Tailwind CSS, Plotly.js (`plotly.js-basic-dist-min`), Papa Parse, `read-excel-file`, Zustand, Zod, `idb`, Lucide Icons, and TanStack Virtual. Production builds distribute complete license and third-party notices at `/LICENSE.txt` and `/THIRD_PARTY_NOTICES.txt`.
