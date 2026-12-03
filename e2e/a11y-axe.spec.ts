import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';

async function expectNoSeriousAxe(page: import('@playwright/test').Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    serious,
    `Axe serious/critical violations at "${label}":\n${serious
      .map((v) => `${v.id} (${v.impact}): ${v.description} -> ${v.nodes.map((n) => n.target.join(' ')).join('; ')}`)
      .join('\n')}`,
  ).toEqual([]);
}

for (const vp of [
  { name: 'desktop-1366', width: 1366, height: 768 },
  { name: 'mobile-390', width: 390, height: 844 },
]) {
  test(`Axe accessibility audit (${vp.name}): dark & light themes, fresh, import steps, error state, export dialog`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    // 1. Fresh workspace (dark theme)
    await expectNoSeriousAxe(page, `${vp.name} fresh dark`);

    // 2. Toggle to light theme and wait for CSS color transition to finish
    await page.getByTestId('ui-theme-toggle').click();
    await page.waitForTimeout(250);
    await expectNoSeriousAxe(page, `${vp.name} fresh light`);

    // Toggle back to dark for remaining checks
    await page.getByTestId('ui-theme-toggle').click();
    await page.waitForTimeout(250);

    // 3. Export dialog
    await page.getByTestId('topbar-export-btn').click();
    await expect(page.getByTestId('export-preview-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });
    await expectNoSeriousAxe(page, `${vp.name} export dialog`);
    await page.keyboard.press('Escape');

    // 4. Import wizard step 1 (source) + error state + step 2 (mapping & validation summary)
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await expectNoSeriousAxe(page, `${vp.name} import step 1`);

    await page.getByTestId('import-file-input').setInputFiles({
      name: 'bad.xls',
      mimeType: 'application/vnd.ms-excel',
      buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0]),
    });
    await expect(page.getByTestId('import-error-alert')).toBeVisible();
    await expectNoSeriousAxe(page, `${vp.name} import error state`);

    const csvFixturePath = join(process.cwd(), 'tests', 'fixtures', 'journey-b.csv');
    await page
      .getByTestId('import-file-input')
      .setInputFiles({
        name: 'journey-b.csv',
        mimeType: 'text/csv',
        buffer: readFileSync(csvFixturePath),
      });
    await expect(page.getByTestId('import-validation-summary')).toBeVisible();
    await expectNoSeriousAxe(page, `${vp.name} import mapping & summary`);
  });
}
