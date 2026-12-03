import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';

test('Journey C: Customize 2 series -> save .plotevia.json -> reload -> reopen -> corrupt/future rejected safely', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
    timeout: 15_000,
  });

  // Customize title and add a second series
  await page.getByTestId('panel-tab-style').click();
  await page.getByTestId('style-chart-title').fill('Dual Channel Calibration');

  await page.getByTestId('panel-tab-series').click();
  await page.getByTestId('add-series-btn').click();
  await page.getByTestId('series-name-input').fill('Secondary channel');
  await page.getByTestId('series-color-047857').click();

  await page.getByTestId('panel-tab-fit').click();
  await page.getByTestId('fit-kind-linear').click();

  // Save .plotevia.json
  const dlPromise = page.waitForEvent('download');
  await page.getByTestId('save-project-btn').click();
  const dl = await dlPromise;
  expect(dl.suggestedFilename()).toMatch(/\.plotevia\.json$/);
  const savedJsonText = readFileSync((await dl.path())!, 'utf8');

  // Switch to blank workspace and reload
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.waitForTimeout(1200); // let blank workspace autosave
  await page.reload();
  await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
    timeout: 15_000,
  });

  // Reopen saved .plotevia.json
  await page.getByTestId('open-project-file-input').setInputFiles({
    name: 'dual-channel.plotevia.json',
    mimeType: 'application/json',
    buffer: Buffer.from(savedJsonText, 'utf8'),
  });

  await page.getByTestId('panel-tab-style').click();
  await expect(page.getByTestId('style-chart-title')).toHaveValue('Dual Channel Calibration');
  await page.getByTestId('panel-tab-series').click();
  await expect(page.getByText('Series (2/10)')).toBeVisible();
  await page.getByRole('button', { name: 'Secondary channel', exact: true }).click();
  await expect(page.getByTestId('series-name-input')).toHaveValue('Secondary channel');

  // Corrupt JSON must fail gracefully without altering active workspace
  await page.getByTestId('open-project-file-input').setInputFiles({
    name: 'corrupt.plotlab.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{bad json', 'utf8'),
  });
  await expect(page.getByTestId('app-toast')).toContainText('not valid JSON');
  await expect(page.getByTestId('series-name-input')).toHaveValue('Secondary channel');

  // Future schemaVersion must fail gracefully without altering active workspace
  const parsed = JSON.parse(savedJsonText) as Record<string, unknown>;
  parsed.schemaVersion = 99;
  await page.getByTestId('open-project-file-input').setInputFiles({
    name: 'future.plotlab.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(parsed), 'utf8'),
  });
  await expect(page.getByTestId('app-toast')).toContainText('newer Plotevia');
  await expect(page.getByTestId('series-name-input')).toHaveValue('Secondary channel');
});
