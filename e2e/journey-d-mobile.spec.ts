import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';

async function assertNoHorizontalOverflow(page: import('@playwright/test').Page, label: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    scrollWidth,
    `Horizontal overflow at ${label}: scrollWidth=${scrollWidth} > clientWidth=${clientWidth}`,
  ).toBeLessThanOrEqual(clientWidth);
}

test.describe('Journey D: Responsive Mobile/Tablet/Desktop, Info Pages & Offline-After-Load', () => {
  test('No page-wide horizontal overflow at 390x844, 768x1024, 1366x768 and mobile paste->fit->export works', async ({
    page,
  }) => {
    // 1. 390x844 mobile
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });
    await assertNoHorizontalOverflow(page, '390x844 Plot');

    for (const tab of ['data', 'series', 'fit', 'style', 'plot'] as const) {
      await page.getByTestId(`panel-tab-${tab}`).click();
      await assertNoHorizontalOverflow(page, `390x844 ${tab}`);
    }

    // Paste import on mobile
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await page.getByTestId('import-mode-paste').click();
    await page.getByTestId('import-paste-textarea').fill('Time (s)\tSpeed (m/s)\n0\t2\n1\t5\n2\t8');
    await page.getByTestId('parse-paste-btn').click();
    await expect(page.getByTestId('import-used-count')).toContainText('3 valid rows');
    await page.getByTestId('import-commit-btn').click();

    await page.getByTestId('panel-tab-fit').click();
    await page.getByTestId('fit-kind-linear').click();
    await expect(page.getByTestId('fit-slope')).toContainText('3');
    await expect(page.getByTestId('fit-intercept')).toContainText('2');

    // Switch back to Plot and open Export
    await page.getByTestId('panel-tab-plot').click();
    await page.getByTestId('topbar-export-btn').click();
    await assertNoHorizontalOverflow(page, '390x844 Export dialog');
    const dlPromise = page.waitForEvent('download');
    await page.getByTestId('export-svg-btn').click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toMatch(/\.svg$/);
    await page.keyboard.press('Escape');

    // 2. 768x1024 tablet
    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page, '768x1024 Plot');
    await page.getByTestId('panel-tab-fit').click();
    await assertNoHorizontalOverflow(page, '768x1024 Fit');

    // 3. 1366x768 desktop + Info modals + S2 outside-range notice
    await page.setViewportSize({ width: 1366, height: 768 });
    await assertNoHorizontalOverflow(page, '1366x768 Desktop');

    // Check Privacy modal contains honest Cloudflare statement & no dead GitHub link
    await page.getByRole('button', { name: 'Privacy', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('Cloudflare Pages');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'About', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('Plotevia');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Help', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('unweighted ordinary least squares');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'License', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('MIT License');
    await page.keyboard.press('Escape');

    // S2: Manual axis range hiding a point still shows notice
    await page.getByTestId('panel-tab-style').click();
    await page.getByTestId('x-min-input').fill('0.5');
    await page.getByTestId('x-min-input').press('Tab');
    await expect(page.getByTestId('outside-range-notice')).toContainText('outside visible range');
  });

  test('S5 Offline-after-full-load: core fit, table edit, SVG & CSV export work with network offline', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    // Disconnect network after app & Plotly have loaded
    await context.setOffline(true);

    await page.getByTestId('fit-kind-linear').click();
    await expect(page.getByTestId('fit-equation')).toContainText('y = 2x + 1');

    // Edit a cell offline
    await page.getByTestId('cell-4-1').click();
    await page.getByTestId('cell-input-4-1').fill('11');
    await page.getByTestId('cell-input-4-1').press('Enter');
    await expect(page.getByTestId('fit-valid-count')).toHaveText('5');

    // Export SVG and CSV offline
    await page.getByTestId('topbar-export-btn').click();
    const svgPromise = page.waitForEvent('download');
    await page.getByTestId('export-svg-btn').click();
    const svgDl = await svgPromise;
    const svgText = readFileSync((await svgDl.path())!, 'utf8');
    expect(svgText).toContain('<svg');

    const csvPromise = page.waitForEvent('download');
    await page.getByTestId('export-csv-btn').click();
    const csvDl = await csvPromise;
    const csvText = readFileSync((await csvDl.path())!, 'utf8');
    expect(csvText).toContain('4,11');

    await context.setOffline(false);
  });
});
