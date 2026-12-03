import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const ASSETS_DIR = join(ROOT, 'dist', 'assets');
const SCREENSHOTS_DIR = join(ROOT, 'docs', 'screenshots');
mkdirSync(SCREENSHOTS_DIR, { recursive: true });

// 1. Measure bundle sizes from dist/assets
const assetFiles = readdirSync(ASSETS_DIR).sort();
const measurements = [];
for (const file of assetFiles) {
  const buf = readFileSync(join(ASSETS_DIR, file));
  measurements.push({
    file,
    rawBytes: buf.byteLength,
    gzipBytes: gzipSync(buf).byteLength,
  });
}

const initialJs = measurements.filter(
  (m) => m.file.startsWith('index-') && m.file.endsWith('.js'),
);
const initialJsGzipKb = initialJs.reduce((acc, m) => acc + m.gzipBytes, 0) / 1024;
console.log(`Initial JS gzip: ${initialJsGzipKb.toFixed(2)} KB (budget <= 250.00 KB)`);
if (initialJsGzipKb > 250) {
  console.error('ERROR: Initial JS exceeds 250 KB gzip budget!');
  process.exit(1);
}

// 2. Start vite preview and measure 5,000-point render + capture screenshots
const previewProc = spawn(
  process.platform === 'win32' ? 'npm.cmd' : 'npm',
  ['run', 'preview'],
  { stdio: 'pipe', shell: process.platform === 'win32' },
);

async function waitForServer(url, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Preview server did not start in time.');
}

let render5kMs = 0;
let rerender5kMs = 0;

try {
  await waitForServer('http://127.0.0.1:4173');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });

  await page.goto('http://127.0.0.1:4173');
  await page.getByTestId('main-plotly-chart').locator('svg.main-svg').first().waitFor({ state: 'visible' });

  // Capture desktop-dark screenshot (with linear fit enabled for calibration)
  await page.getByTestId('fit-kind-linear').click();
  await page.waitForTimeout(1150);
  await page.screenshot({ path: join(SCREENSHOTS_DIR, 'desktop-dark.png') });

  // Capture desktop-light screenshot (load iv-noisy sample in light UI)
  await page.getByTestId('panel-tab-data').click();
  await page.getByTestId('load-example-iv-noisy').click();
  await page.getByTestId('ui-theme-toggle').click();
  await page.getByTestId('panel-tab-fit').click();
  const dismissBtn = page.getByRole('button', { name: 'Dismiss notification' });
  if (await dismissBtn.isVisible()) await dismissBtn.click();
  await page.waitForTimeout(1150);
  await page.screenshot({ path: join(SCREENSHOTS_DIR, 'desktop-light.png') });

  // Capture tablet 768x1024 screenshot
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.getByTestId('ui-theme-toggle').click(); // back to dark
  await page.getByTestId('panel-tab-plot').click();
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(SCREENSHOTS_DIR, 'tablet-768.png') });

  // Capture mobile 390x844 screenshot
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(SCREENSHOTS_DIR, 'mobile-390.png') });

  // Measure 5,000-point CSV import + plot render + re-render in Chromium
  await page.setViewportSize({ width: 1366, height: 768 });
  const lines = ['X (s),Y (V)'];
  for (let i = 0; i < 5000; i++) {
    lines.push(`${i},${(2 * i + 1 + Math.sin(i) * 0.25).toFixed(4)}`);
  }
  const csv5k = lines.join('\n');

  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByTestId('import-file-input').setInputFiles({
    name: 'bench-5000.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv5k, 'utf8'),
  });
  await page.getByTestId('import-used-count').waitFor({ state: 'visible' });

  const t0 = performance.now();
  await page.getByTestId('import-commit-btn').click();
  await page.getByTestId('fit-valid-count').filter({ hasText: '5000' }).waitFor({ state: 'visible' });
  // Wait for Plotly points to paint inside main-plotly-chart
  await page.waitForFunction(() => {
    const pts = document.querySelectorAll('[data-testid="main-plotly-chart"] svg.main-svg .scatterlayer .points path');
    return pts.length >= 5000;
  });
  render5kMs = Math.round(performance.now() - t0);

  // Measure re-render time when toggling Linear fit on 5,000 points
  const t1 = performance.now();
  await page.getByTestId('fit-kind-linear').click();
  await page.getByTestId('fit-equation').waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const traces = document.querySelectorAll('[data-testid="main-plotly-chart"] svg.main-svg .scatterlayer .trace');
    return traces.length >= 2;
  });
  rerender5kMs = Math.round(performance.now() - t1);

  console.log(`5,000-point initial render: ${render5kMs} ms | 5,000-point fit re-render: ${rerender5kMs} ms`);
  await browser.close();
} finally {
  if (process.platform === 'win32' && previewProc.pid) {
    spawn('taskkill', ['/pid', String(previewProc.pid), '/f', '/t']);
  } else {
    previewProc.kill('SIGKILL');
  }
}

// 3. Write docs/PERFORMANCE.md
const tableRows = measurements
  .map(
    (m) =>
      `| \`${m.file}\` | ${(m.rawBytes / 1024).toFixed(2)} KB | ${(m.gzipBytes / 1024).toFixed(2)} KB |`,
  )
  .join('\n');

const perfMd = `# Plotevia Performance Report

Measured on: ${new Date().toISOString()}
Build command: \`npm run build\` (Vite 8 production bundle)
Browser benchmark: Headless Chromium (1366×768) against \`npm run preview\`

## Bundle Size Budgets
- **Initial JS gzip budget:** ≤ 250.00 KB
- **Measured initial JS gzip (\`index-*.js\`):** **${initialJsGzipKb.toFixed(2)} KB** (PASS)

### Built Asset Breakdown (\`dist/assets/\`)
| Asset | Raw Size | Gzip Size |
|---|---|---|
${tableRows}

## 5,000-Point Rendering Benchmark
- **Dataset:** 5,000 XY points imported from CSV, rendered with vector SVG (\`scatter\`, no \`scattergl\`, no hidden downsampling)
- **5,000-point initial plot render:** ${render5kMs} ms
- **5,000-point re-render with linear OLS fit:** ${rerender5kMs} ms (target ≤ 1,000 ms: ${rerender5kMs <= 1000 ? 'PASS' : 'EXCEEDS 1,000 ms'})

## Captured Screenshots
- \`docs/screenshots/desktop-dark.png\` (1366×768 dark UI, calibration example + linear fit)
- \`docs/screenshots/desktop-light.png\` (1366×768 light UI, noisy I–V example + error bars + fit)
- \`docs/screenshots/tablet-768.png\` (768×1024 tablet layout)
- \`docs/screenshots/mobile-390.png\` (390×844 mobile layout)
`;

writeFileSync(join(ROOT, 'docs', 'PERFORMANCE.md'), perfMd, 'utf8');
if (rerender5kMs > 1000) {
  console.error(`ERROR: 5,000-point re-render (${rerender5kMs} ms) exceeded 1,000 ms P1 threshold!`);
  process.exit(1);
}
process.exit(0);
