# Plotevia Performance Report

Measured on: 2026-12-03T10:21:01.959Z
Build command: `npm run build` (Vite 8 production bundle)
Browser benchmark: Headless Chromium (1366×768) against `npm run preview`

## Bundle Size Budgets
- **Initial JS gzip budget:** ≤ 250.00 KB
- **Measured initial JS gzip (`index-*.js`):** **157.86 KB** (PASS)

### Built Asset Breakdown (`dist/assets/`)
| Asset | Raw Size | Gzip Size |
|---|---|---|
| `importWorker-uRQUo8jX.js` | 91.53 KB | 27.37 KB |
| `index-BNOeA3c3.js` | 547.93 KB | 157.86 KB |
| `index-BmYAEMUi.css` | 25.39 KB | 5.57 KB |
| `plotly-BWi-l5t9.js` | 1124.02 KB | 372.58 KB |
| `rolldown-runtime-Dl_DZoUm.js` | 0.58 KB | 0.35 KB |
| `xlsx-BtQikN-w.js` | 65.25 KB | 18.40 KB |

## 5,000-Point Rendering Benchmark
- **Dataset:** 5,000 XY points imported from CSV, rendered with vector SVG (`scatter`, no `scattergl`, no hidden downsampling)
- **5,000-point initial plot render:** 351 ms
- **5,000-point re-render with linear OLS fit:** 219 ms (target ≤ 1,000 ms: PASS)

## Captured Screenshots
- `docs/screenshots/desktop-dark.png` (1366×768 dark UI, calibration example + linear fit)
- `docs/screenshots/desktop-light.png` (1366×768 light UI, noisy I–V example + error bars + fit)
- `docs/screenshots/tablet-768.png` (768×1024 tablet layout)
- `docs/screenshots/mobile-390.png` (390×844 mobile layout)
