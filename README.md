# Plotevia — Scientific Graphing, Beautifully Simple

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Architecture: Zero-Backend Static SPA](https://img.shields.io/badge/Architecture-Zero--Backend%20Static%20SPA-0ea5e9.svg)](#privacy--local-processing)
[![Security: Strict CSP (No unsafe-eval)](https://img.shields.io/badge/CSP-No%20unsafe--eval-16a34a.svg)](public/_headers)

**Plotevia** is a free, open-source, zero-account, privacy-first browser scientific graphing workspace for turning measurements into clean charts, transparent regression analyses, and report-grade exports.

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

- **Instant starter workspace:** First visit plots the bundled load-cell calibration dataset immediately, with a picker for `calibration`, `spring` (quadratic), and `iv-noisy` (with uncertainty bars).
- **Guided data import:** Paste tabular text from spreadsheets or import CSV/TSV (auto-delimiter, UTF-8 / UTF-16 BOM / Windows-1252) and modern `.xlsx` workbooks with sheet selection, header-row choice, decimal-separator mode (`.` or `,`), and X/Y/error-bar column mapping.
- **Strict numeric parsing & provenance:** Raw cells and parsed numeric values are tracked separately; blanks are never coerced to zero; invalid cells show explicit row-level reasons (`empty`, `non-numeric`, `non-finite`, `separator-ambiguous`, `out-of-range`, `underflow`, `date-unsupported`, `boolean`); valid replicate X values are retained.
- **Editable ARIA data table:** Keyboard-navigable grid (`Arrow` keys, `Enter`/`F2` edit, `Escape` cancel), row virtualization above 1,000 rows, add/delete row, append/rename column, undoable Sort by X, and 100-step undo/redo.
- **Graph studio:** 1–10 series (tested with 5), scatter and line+markers, axis labels and units, manual/auto bounds, linear and logarithmic axis validation, 3 chart presets (`Lab Paper`, `Modern Dark`, `Presentation`), zoom/pan state synced to project, and symmetric/asymmetric visual-only Y error bars.
- **Numerically stable OLS regression:** Centered two-pass linear OLS and scaled Householder-QR quadratic OLS with conditioning checks, constant-Y `R² = undefined` handling, unit-aware equations, centered-form display on large-offset quadratics, optional on-chart equation annotation, and copyable results.
- **Preview-matched exports & recovery:** Dedicated live export preview at Report (`900×600`), Slide (`1280×720`), Square (`800×800`), or Custom (`300–4000 px`) sizes; PNG (`1×`/`2×`/`3×`, capped at 8192 px/side and 24 MP), vector SVG, formula-safe long-format CSV, JSON/TXT analysis summaries, versioned `.plotevia.json` save/open (with full backward compatibility for legacy `.plotlab.json` projects), and IndexedDB `current`/`previous` autosave recovery.

---

## 30-Second User Demo Script

1. Open Plotevia — the **Load-cell calibration** dataset is plotted immediately with no sign-up screen.
2. Click **Linear** in the left **Fit** panel to fit `y = 2x + 1` (`m = 2 mV/g`, `b = 1 mV`, `R² = 1`) and copy the equation.
3. Click **Import**, drop a CSV/XLSX or paste spreadsheet columns, inspect the valid vs excluded row counts, and commit.
4. Click **Export** in the top bar to preview at Report `900×600`, then download crisp vector **SVG**, **2× PNG** (`1800×1200 px`), or formula-safe long **CSV**.

---

## Privacy & Local Processing

Plotevia runs entirely in your browser. Files you open or paste, and your projects, are processed on your device and never uploaded. Autosave uses your browser's storage (IndexedDB) on this device only. The site is served as static files by Cloudflare Pages; like any web host, Cloudflare receives standard request information (such as IP address and browser type) when you load the site. Plotevia itself adds no analytics, cookies or trackers.

> **Moving between devices or domains:** Browser IndexedDB autosave storage is origin-scoped and does not automatically transfer across website domains or browsers. Always use **Save** (`Ctrl/Cmd + S`) to export a portable `.plotevia.json` project file before switching devices or domains (Plotevia also opens legacy `.plotlab.json` files directly).

---

## Scientific Methodology & Known Limitations

- **Unweighted OLS only:** Linear and quadratic fits minimize vertical squared residuals on full-precision valid `(X, Y)` pairs. Mapped Y error bars are visual uncertainties only and do **not** perform weighted regression.
- **Constant Y:** When Y has zero variance within numerical tolerance, slope/intercept are reported and `R²` is reported as `undefined (Y is constant)` rather than dividing by zero or displaying `NaN`.
- **No automatic unit conversion:** Axis units are user text and are propagated symbolically to fit coefficients (`yUnit/xUnit`, `yUnit/xUnit²`, `yUnit`) without unit simplification or scaling.
- **No silent downsampling:** Plotevia preserves full numeric precision and plots all valid points up to documented safety limits (CSV/XLSX ≤ 10 MB, paste ≤ 5 MB, `.plotevia.json`/`.plotlab.json` ≤ 25 MB, 100,000 rows × 200 columns, 50,000 plotted points).
- **Document embedding:** Dedicated PDF generation is deferred in v1; insert exported vector **SVG** or high-DPI **PNG** files directly into Word, LaTeX, or Google Docs.

---

## Local Development & Verification

Prerequisites: Node.js Active LTS (`24` in `.nvmrc`, `>=22.0.0` in `package.json`).

```bash
npm ci
npm run dev        # Start local Vite dev server
npm run verify     # Run ESLint, TypeScript strict check, Vitest unit tests, and production build
npm run test:e2e   # Run Chromium Playwright E2E + axe accessibility + CSP/network-guard suite
```

To run Firefox or WebKit locally (once Playwright browsers are installed via `npx playwright install firefox webkit`):

**Bash / macOS / Linux:**

```bash
ALL_BROWSERS=1 npx playwright test
```

**Windows PowerShell:**

```powershell
$env:ALL_BROWSERS='1'; npx playwright test
```

---

## Static Deployment (Cloudflare Pages)

Plotevia builds into a pure static bundle in `dist/` with strict CSP headers in `public/_headers` (no `unsafe-eval`, no `404.html` so Cloudflare's SPA fallback works natively).

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Environment variables:** None required
- **Analytics:** Keep **Cloudflare Web Analytics disabled** to preserve the zero-tracker guarantee.

---

## License & Credits

Licensed under the [MIT License](LICENSE). Built with open-source packages including React, Vite, Tailwind CSS, Plotly.js (`plotly.js-basic-dist-min`), Papa Parse, `read-excel-file`, Zustand, Zod, `idb`, Lucide Icons, and TanStack Virtual. Production builds distribute full license and attribution texts at `/LICENSE.txt` and `/THIRD_PARTY_NOTICES.txt`.
