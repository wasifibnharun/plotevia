import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test, expect } from './fixtures';

test.describe('Release Hardening Suite (P1-1, P1-3, P1-4, P1-5, P1-6)', () => {
  test('P1-1: Log axis auto-reverts when X becomes 0, one-sided X min=2 is honored, and >50,000 pts disables export cleanly', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    // 1. Load positive dataset via paste (X=1, 2, 4), enable Log X + Linear fit
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await page.getByTestId('import-mode-paste').click();
    await page.getByTestId('import-paste-textarea').fill('X\tY\n1\t2\n2\t4\n4\t8');
    await page.getByTestId('parse-paste-btn').click();
    await page.getByTestId('import-commit-btn').click();

    await page.getByTestId('panel-tab-style').click();
    await page.getByTestId('x-scale-log-btn').click();
    await expect(page.getByTestId('x-scale-log-btn')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('panel-tab-fit').click();
    await page.getByTestId('fit-kind-linear').click();
    await expect(page.getByTestId('fit-valid-count')).toHaveText('3');

    // Edit X[0] to '0' -> Log X must revert cleanly to linear with a warning toast so plot matches fit (3 points)
    await page.getByTestId('cell-0-0').click();
    await page.getByTestId('cell-input-0-0').fill('0');
    await page.getByTestId('cell-input-0-0').press('Enter');

    await expect(page.getByTestId('app-toast')).toContainText(/log x/i);
    await page.getByTestId('panel-tab-style').click();
    await expect(page.getByTestId('x-scale-log-btn')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('x-scale-log-btn')).toBeDisabled();

    // 2. Set ONLY X min = 2 (leaving X max blank) -> rendered Plotly xaxis.range[0] must be >= 2
    await page.getByTestId('x-min-input').fill('2');
    await page.getByTestId('x-min-input').press('Tab');
    await page.waitForTimeout(250);
    const renderedMin = await page.evaluate(() => {
      const plotEl = document.querySelector('[data-testid="main-plotly-chart"]') as {
        layout?: { xaxis?: { range?: [number, number]; autorange?: boolean } };
      } | null;
      return plotEl?.layout?.xaxis ?? null;
    });
    expect(renderedMin?.autorange).toBe(false);
    expect(renderedMin?.range?.[0]).toBe(2);

    // 3. Open a 50,001-point project -> early fit block, chart blocked notice, Export buttons disabled
    const calFixture = resolve(
      process.cwd(),
      'tests',
      'fixtures',
      'legacy-plotlab-calibration.plotlab.json',
    );
    const { readFileSync } = await import('node:fs');
    const proj = JSON.parse(readFileSync(calFixture, 'utf8')) as {
      tables: Array<{ rows: string[][] }>;
    };
    proj.tables[0]!.rows = Array.from({ length: 50_001 }, (_, i) => [
      String(i),
      String(2 * i + 1),
      '0.1',
    ]);

    await page.getByTestId('open-project-file-input').setInputFiles({
      name: 'over-50k.plotevia.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(proj), 'utf8'),
    });

    await expect(page.getByTestId('chart-point-limit-blocked')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('panel-tab-fit').click();
    await expect(page.getByTestId('fit-error-message')).toContainText(/50,000/i);

    await page.getByTestId('topbar-export-btn').click();
    await expect(page.getByTestId('export-point-limit-error')).toBeVisible();
    await expect(page.getByTestId('export-svg-btn')).toBeDisabled();
    await expect(page.getByTestId('export-png-btn')).toBeDisabled();
  });

  test('P1-4: Asymmetric error bars with partial/missing/negative bounds draw ONLY fully valid bars', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await page.getByTestId('import-mode-paste').click();
    await page
      .getByTestId('import-paste-textarea')
      .fill('X\tY\tPlus\tMinus\n1\t10\t1\t\n2\t20\t1\t2\n3\t30\t\t\n4\t40\t-1\t1');
    await page.getByTestId('parse-paste-btn').click();
    await expect(page.getByTestId('import-used-count')).toContainText('4 valid rows');
    await page.locator('#import-err-mode').selectOption('asymmetric');
    await page.locator('#import-err-plus').selectOption('2');
    await page.locator('#import-err-minus').selectOption('3');
    await page.getByTestId('import-commit-btn').click();

    await expect(page.getByTestId('fit-valid-count')).toHaveText('4');
    await page.waitForTimeout(300);

    const errorPathCount = await page.evaluate(() => {
      const paths = document.querySelectorAll('[data-testid="main-plotly-chart"] path.yerror');
      return paths.length;
    });
    expect(errorPathCount).toBe(1);
  });

  test('P1-6: Mobile 390x844 dialog traps Tab/Shift+Tab, restores focus on Escape, and keeps >= 44px touch targets', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    const zoomInBox = await page.getByRole('button', { name: 'Zoom in' }).boundingBox();
    expect(zoomInBox).not.toBeNull();
    expect(zoomInBox!.height).toBeGreaterThanOrEqual(44);
    expect(zoomInBox!.width).toBeGreaterThanOrEqual(44);

    const importBox = await page.getByRole('button', { name: 'Import', exact: true }).boundingBox();
    expect(importBox).not.toBeNull();
    expect(importBox!.height).toBeGreaterThanOrEqual(44);
    expect(importBox!.width).toBeGreaterThanOrEqual(44);

    const exportBtn = page.getByTestId('topbar-export-btn');
    await exportBtn.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const initialInside = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return Boolean(dlg && document.activeElement && dlg.contains(document.activeElement));
    });
    expect(initialInside).toBe(true);

    await page.keyboard.press('Shift+Tab');
    const afterShiftTab = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      const active = document.activeElement;
      return {
        inside: Boolean(dlg && active && dlg.contains(active)),
        label: active?.getAttribute('aria-label') || active?.textContent?.trim() || '',
      };
    });
    expect(afterShiftTab.inside).toBe(true);
    expect(afterShiftTab.label).not.toBe('Close export dialog');

    await page.keyboard.press('Tab');
    const afterTab = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return Boolean(dlg && document.activeElement && dlg.contains(document.activeElement));
    });
    expect(afterTab).toBe(true);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    const restoredTestId = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    expect(restoredTestId).toBe('topbar-export-btn');
  });

  test('P1-6: Coalesced typing in chart title undoes in a single Undo step', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    await page.getByTestId('panel-tab-style').click();
    const titleInput = page.getByTestId('style-chart-title');
    const initialTitle = await titleInput.inputValue();

    await titleInput.click();
    await page.keyboard.press('End');
    await titleInput.pressSequentially(' ABC');
    await expect(titleInput).toHaveValue(`${initialTitle} ABC`);

    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(titleInput).toHaveValue(initialTitle);
  });

  test('P1-3 & P1-5: Real .xlsx upload preserves #DIV/0! diagnostic and lazily switches sheets', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('button', { name: 'Import', exact: true }).click();
    const xlsxPath = join(process.cwd(), 'tests', 'fixtures', 'scientific-workbook.xlsx');
    await page.getByTestId('import-file-input').setInputFiles({
      name: 'scientific-workbook.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: readFileSync(xlsxPath),
    });

    await expect(page.getByTestId('import-validation-summary')).toContainText(
      'Non-finite or spreadsheet error',
    );
    await page.getByTestId('import-sheet-select').selectOption('1');
    await expect(page.getByTestId('import-used-count')).toContainText('3 valid rows');

    await page.getByTestId('import-commit-btn').click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByTestId('fit-valid-count')).toHaveText('3');
  });
});
