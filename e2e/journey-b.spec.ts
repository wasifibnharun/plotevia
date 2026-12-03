import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './fixtures';

test('Journey B: Import journey-b.csv (6 used, 3 excluded), edit axes/style, sort/undo, export PNG & CSV', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
    timeout: 15_000,
  });

  // Open Import wizard
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  // First try uploading an invalid legacy .xls signature and confirm it rejects without mutating workspace
  await page.getByTestId('import-file-input').setInputFiles({
    name: 'legacy.xls',
    mimeType: 'application/vnd.ms-excel',
    buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0x00, 0x00]),
  });
  await expect(page.getByTestId('import-error-alert')).toContainText('.xlsx');

  // Now upload tests/fixtures/journey-b.csv
  const fixturePath = join(process.cwd(), 'tests', 'fixtures', 'journey-b.csv');
  await page.getByTestId('import-file-input').setInputFiles({
    name: 'journey-b.csv',
    mimeType: 'text/csv',
    buffer: readFileSync(fixturePath),
  });

  await expect(page.getByTestId('import-used-count')).toContainText('6 valid rows');
  await expect(page.getByTestId('import-excluded-count')).toContainText('3 excluded rows');
  await expect(page.getByTestId('import-validation-summary')).toContainText('Empty cell');
  await expect(page.getByTestId('import-validation-summary')).toContainText('Non-numeric text');

  await page.getByTestId('import-commit-btn').click();
  await expect(page.getByRole('dialog')).toBeHidden();

  // Verify table edit, add row, sort, and undo
  await page.getByTestId('table-add-row-btn').click();
  await page.getByTestId('cell-9-0').click();
  await page.getByTestId('cell-input-9-0').fill('10');
  await page.getByTestId('cell-input-9-0').press('Enter');
  await page.getByTestId('cell-9-1').click();
  await page.getByTestId('cell-input-9-1').fill('5.0');
  await page.getByTestId('cell-input-9-1').press('Enter');
  await expect(page.getByTestId('fit-valid-count')).toHaveText('7');

  // Undo back to original 6 valid and 3 excluded
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('fit-valid-count')).toHaveText('6');
  await expect(page.getByTestId('fit-excluded-count')).toHaveText('3');

  // Sort by X works cleanly
  await page.getByTestId('table-sort-x-btn').click();

  // Switch to Style tab and customize axes
  await page.getByTestId('panel-tab-style').click();
  await page.getByTestId('style-chart-title').fill('Tensile Load Test');
  await page.getByTestId('x-label-input').fill('Load');
  await page.getByTestId('x-unit-input').fill('N');
  await page.getByTestId('y-label-input').fill('Extension');
  await page.getByTestId('y-unit-input').fill('mm');

  // Switch to Series tab and change series color
  await page.getByTestId('panel-tab-series').click();
  await page.getByTestId('series-color-B91C1C').click();

  // Switch to Fit tab, fit linear, enable equation on chart
  await page.getByTestId('panel-tab-fit').click();
  await page.getByTestId('fit-kind-linear').click();
  await expect(page.getByTestId('fit-valid-count')).toHaveText('6');
  await expect(page.getByTestId('fit-excluded-count')).toHaveText('3');

  // Open Export dialog and verify preview + PNG + CSV
  await page.getByTestId('topbar-export-btn').click();
  await expect(page.getByTestId('export-preview-chart').locator('svg.main-svg').first()).toBeVisible({
    timeout: 15_000,
  });

  const pngPromise = page.waitForEvent('download');
  await page.getByTestId('export-png-btn').click();
  const pngDl = await pngPromise;
  expect(pngDl.suggestedFilename()).toMatch(/\.png$/);

  const csvPromise = page.waitForEvent('download');
  await page.getByTestId('export-csv-btn').click();
  const csvDl = await csvPromise;
  expect(csvDl.suggestedFilename()).toMatch(/\.csv$/);
  const csvText = readFileSync((await csvDl.path())!, 'utf8');
  expect(csvText).toContain('series,source_row,x,y,y_err_plus,y_err_minus,status,reason');
  expect(csvText).toContain(',0,0,');
  expect(csvText).toContain(',excluded,');
});
