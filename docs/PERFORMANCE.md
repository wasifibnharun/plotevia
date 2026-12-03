# Plotevia Performance Report

Measured on: 2026-12-03T09:07:51.857Z
Build command: `npm run build` (Vite 8 production bundle)
Browser benchmark: Headless Chromium (1366×768) against `npm run preview`

## Bundle Size Budgets
- **Initial JS gzip budget:** ≤ 250.00 KB
- **Measured initial JS gzip (`index-*.js`):** **152.15 KB** (PASS)

### Built Asset Breakdown (`dist/assets/`)
| Asset | Raw Size | Gzip Size |
|---|---|---|
| `importWorker-CmUVVXUi.js` | 72.56 KB | 22.88 KB |
| `index-B4YHqYzJ.js` | 529.24 KB | 152.15 KB |
| `index-DMPp7GrX.css` | 24.78 KB | 5.48 KB |
| `plotly-Ntv0ACfI.js` | 1124.01 KB | 372.57 KB |

## 5,000-Point Rendering Benchmark
- **Dataset:** 5,000 XY points imported from CSV, rendered with vector SVG (`scatter`, no `scattergl`, no hidden downsampling)
- **5,000-point initial plot render:** 246 ms
- **5,000-point re-render with linear OLS fit:** 187 ms (target ≤ 1,000 ms: PASS)

## Captured Screenshots
- `docs/screenshots/desktop-dark.png` (1366×768 dark UI, calibration example + linear fit)
- `docs/screenshots/desktop-light.png` (1366×768 light UI, noisy I–V example + error bars + fit)
- `docs/screenshots/tablet-768.png` (768×1024 tablet layout)
- `docs/screenshots/mobile-390.png` (390×844 mobile layout)
