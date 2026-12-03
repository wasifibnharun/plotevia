import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';

test('Journey A: First-run calibration -> Linear fit (m=2, b=1, R²=1) -> Copy equation -> SVG export', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');

  // First visit (no autosave) immediately plots the calibration dataset
  const mainChart = page.getByTestId('main-plotly-chart');
  await expect(mainChart.locator('svg.main-svg').first()).toBeVisible({ timeout: 15_000 });
  await expect(mainChart).toContainText('Load-cell calibration curve');
  await expect(mainChart).toContainText('Reference mass (g)');
  await expect(mainChart).toContainText('Sensor output (mV)');

  // Select Fit -> Linear
  await page.getByTestId('fit-kind-linear').click();

  await expect(page.getByTestId('fit-slope')).toContainText('2 mV/g');
  await expect(page.getByTestId('fit-intercept')).toContainText('1 mV');
  await expect(page.getByTestId('fit-r2')).toHaveText('1');
  await expect(page.getByTestId('fit-equation')).toContainText('y = 2x + 1');

  // Copy equation
  await page.getByTestId('copy-equation-btn').click();
  await expect(page.getByTestId('app-toast')).toContainText('y = 2x + 1');

  // Open Export dialog and download SVG
  await page.getByTestId('topbar-export-btn').click();
  await expect(page.getByTestId('export-preview-chart').locator('svg.main-svg').first()).toBeVisible({
    timeout: 15_000,
  });

  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-svg-btn').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.svg$/);

  const path = await download.path();
  expect(path).toBeTruthy();
  const svgText = readFileSync(path!, 'utf8');
  expect(svgText).toContain('<svg');
  expect(svgText).toContain('Load-cell calibration curve');
  expect(svgText).toContain('Reference mass (g)');
  expect(svgText).toContain('Sensor output (mV)');
  expect(svgText).toContain('Load-cell response (Linear fit)');
  expect(svgText).toContain('y = 2x + 1');
});
