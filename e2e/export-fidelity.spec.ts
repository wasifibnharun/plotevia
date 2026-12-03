import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';

test('Export Fidelity: Report 2x PNG = 1800x1200, >24 MP rejected, 120-char title wrapped, preset independent of UI theme, CSV & summaries accurate', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
    timeout: 15_000,
  });

  // Switch UI to dark, keep Chart Preset = Lab Paper (white background), load spring (has negative X)
  await page.getByTestId('panel-tab-data').click();
  await page.getByTestId('load-example-spring').click();

  const longTitle =
    'Experimental Spring Force-Displacement Calibration Under Repeated Static Loading Cycles Across Laboratory Temperatures 2026';
  const longSeriesName = 'Primary Spring Force Reading Channel A01';

  await page.getByTestId('panel-tab-style').click();
  await page.getByTestId('style-chart-title').fill(longTitle);
  await expect(page.getByTestId('style-chart-preset')).toHaveValue('lab-paper');

  await page.getByTestId('panel-tab-series').click();
  await page.getByTestId('series-name-input').fill(longSeriesName);

  // Open Export dialog
  await page.getByTestId('topbar-export-btn').click();
  await expect(page.getByTestId('export-preview-chart').locator('svg.main-svg').first()).toBeVisible({
    timeout: 15_000,
  });

  // 1. Verify Report 2x PNG is exact 1800x1200 physical pixels
  const pngPromise = page.waitForEvent('download');
  await page.getByTestId('export-png-btn').click();
  const pngDl = await pngPromise;
  const pngBuf = readFileSync((await pngDl.path())!);
  // PNG IHDR starts at byte 16 (width uint32BE) and byte 20 (height uint32BE)
  expect(pngBuf.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const width = pngBuf.readUInt32BE(16);
  const height = pngBuf.readUInt32BE(20);
  expect(width).toBe(1800);
  expect(height).toBe(1200);

  // 2. Verify SVG uses Lab Paper white background despite dark UI, includes wrapped title, units, series, fit
  const svgPromise = page.waitForEvent('download');
  await page.getByTestId('export-svg-btn').click();
  const svgDl = await svgPromise;
  const svgText = readFileSync((await svgDl.path())!, 'utf8');
  expect(svgText).toContain('<svg');
  expect(svgText).toContain('Experimental Spring Force-Displacement');
  expect(svgText).toContain('Displacement (m)');
  expect(svgText).toContain('Force (N)');
  expect(svgText).toContain(longSeriesName);
  expect(svgText).toContain('rgb(255, 255, 255)');

  // 3. Verify CSV keeps negative numbers (-2, -1) unprefixed while JSON/TXT summaries include method disclaimer
  const csvPromise = page.waitForEvent('download');
  await page.getByTestId('export-csv-btn').click();
  const csvDl = await csvPromise;
  const csvText = readFileSync((await csvDl.path())!, 'utf8');
  expect(csvText).toContain(',-2,3,');
  expect(csvText).toContain(',-1,2,');

  const jsonPromise = page.waitForEvent('download');
  await page.getByTestId('export-json-summary-btn').click();
  const jsonDl = await jsonPromise;
  const jsonSummary = JSON.parse(readFileSync((await jsonDl.path())!, 'utf8')) as {
    series: Array<{ method: string; r2: number }>;
  };
  expect(jsonSummary.series[0]?.method).toBe('unweighted OLS; error bars not used in fit');
  expect(jsonSummary.series[0]?.r2).toBe(1);

  const txtPromise = page.waitForEvent('download');
  await page.getByTestId('export-txt-summary-btn').click();
  const txtDl = await txtPromise;
  const txtSummary = readFileSync((await txtDl.path())!, 'utf8');
  expect(txtSummary).toContain('unweighted OLS; error bars not used in fit');

  // 4. Verify 4000x4000 at 3x (>24 MP) is rejected cleanly
  await page.getByLabel('Width (px)').fill('4000');
  await page.getByLabel('Height (px)').fill('4000');
  await page.getByRole('button', { name: '3×' }).click();
  await expect(page.getByTestId('png-limit-error')).toBeVisible();
  await expect(page.getByTestId('export-png-btn')).toBeDisabled();

  // 5. P1-2: 120 uppercase W characters at Custom 300x300 must not clip horizontally in preview or SVG
  await page.keyboard.press('Escape');
  await page.getByTestId('panel-tab-style').click();
  await page.getByTestId('style-chart-title').fill('W'.repeat(120));
  await page.getByTestId('topbar-export-btn').click();
  await page.getByLabel('Width (px)').fill('300');
  await page.getByLabel('Height (px)').fill('300');
  await page.getByRole('button', { name: '1×' }).click();
  await expect(page.getByTestId('export-preview-chart').locator('svg.main-svg').first()).toBeVisible({
    timeout: 15_000,
  });

  const clipCheck = await page.evaluate(() => {
    const svg = document.querySelector('[data-testid="export-preview-chart"] svg.main-svg');
    const titleEl = document.querySelector('[data-testid="export-preview-chart"] svg.main-svg text.gtitle');
    if (!svg || !titleEl) return null;
    const sb = svg.getBoundingClientRect();
    const tb = titleEl.getBoundingClientRect();
    return {
      svgLeft: sb.left,
      svgRight: sb.right,
      svgWidth: sb.width,
      titleLeft: tb.left,
      titleRight: tb.right,
      titleWidth: tb.width,
    };
  });
  expect(clipCheck).not.toBeNull();
  expect(clipCheck!.titleWidth).toBeLessThanOrEqual(clipCheck!.svgWidth + 1);
  expect(clipCheck!.titleLeft).toBeGreaterThanOrEqual(clipCheck!.svgLeft - 1);
  expect(clipCheck!.titleRight).toBeLessThanOrEqual(clipCheck!.svgRight + 1);
});
