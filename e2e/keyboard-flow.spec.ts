import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';

test('Keyboard-only flow: sample -> linear fit -> SVG export without pointer clicks, Esc closes dialogs', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
    timeout: 15_000,
  });

  // Tab through controls using keyboard only until Fit tab / Linear button
  // First focus the ARIA tablist and test ArrowLeft/ArrowRight navigation
  const fitTab = page.getByTestId('panel-tab-fit');
  await fitTab.focus();
  await expect(fitTab).toBeFocused();
  await page.keyboard.press('ArrowLeft'); // goes to Series
  await expect(page.getByTestId('panel-tab-series')).toBeFocused();
  await page.keyboard.press('ArrowRight'); // back to Fit
  await expect(fitTab).toBeFocused();

  // Tab to Fit Linear button and activate via Enter
  const linearBtn = page.getByTestId('fit-kind-linear');
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    if (await linearBtn.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(linearBtn).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByTestId('fit-slope')).toContainText('2 mV/g');
  await expect(page.getByTestId('fit-r2')).toHaveText('1');

  // Focus Export button in top bar via keyboard (Shift+Tab or focus topbar Export) and activate via Enter
  const exportBtn = page.getByTestId('topbar-export-btn');
  await exportBtn.focus();
  await expect(exportBtn).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByTestId('export-preview-chart').locator('svg.main-svg').first()).toBeVisible({
    timeout: 15_000,
  });

  // Tab to Download SVG button and press Enter
  const svgBtn = page.getByTestId('export-svg-btn');
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    if (await svgBtn.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(svgBtn).toBeFocused();

  const downloadPromise = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  const dl = await downloadPromise;
  const svgText = readFileSync((await dl.path())!, 'utf8');
  expect(svgText).toContain('Load-cell calibration curve');
  expect(svgText).toContain('y = 2x + 1');

  // Esc closes export dialog
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  // Test ARIA grid arrow-key navigation in data table
  const cell00 = page.getByTestId('cell-0-0');
  await cell00.focus();
  await expect(cell00).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('cell-0-1')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('cell-1-1')).toBeFocused();
});
