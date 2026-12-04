import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect } from './fixtures';

const LEGACY_CAL_PATH = resolve(
  process.cwd(),
  'tests',
  'fixtures',
  'legacy-plotlab-calibration.plotlab.json',
);
const LEGACY_DUAL_PATH = resolve(
  process.cwd(),
  'tests',
  'fixtures',
  'legacy-plotlab-dual-series.plotlab.json',
);

test.describe('Plotevia Rebrand & Backward Compatibility Suite', () => {
  test('Opens legacy .plotlab.json, preserves precision/fits/exports, saves .plotevia.json with schema v1, and rejects corrupt/future files safely', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    // 1. Open legacy dual-series .plotlab.json fixture
    await page.getByTestId('open-project-file-input').setInputFiles(LEGACY_DUAL_PATH);
    await page.getByTestId('panel-tab-series').click();
    await expect(page.getByText('Series (2/10)')).toBeVisible();

    await page.getByTestId('panel-tab-fit').click();
    await expect(page.getByTestId('fit-equation')).toContainText('y = 1x² + 2x + 3');
    await expect(page.getByTestId('fit-r2')).toHaveText('1');

    // Verify TXT summary and SVG exports preserve scientific outputs and use Plotevia header
    await page.getByTestId('topbar-export-btn').click();
    await expect(page.getByTestId('export-preview-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    const svgPromise = page.waitForEvent('download');
    await page.getByTestId('export-svg-btn').click();
    const svgDl = await svgPromise;
    const svgText = readFileSync((await svgDl.path())!, 'utf8');
    expect(svgText).toContain('<svg');
    expect(svgText).toContain('Legacy Dual Series Benchmark');

    const txtPromise = page.waitForEvent('download');
    await page.getByTestId('export-txt-summary-btn').click();
    const txtDl = await txtPromise;
    const txtSummary = readFileSync((await txtDl.path())!, 'utf8');
    expect(txtSummary.startsWith('Plotevia Analysis Summary')).toBe(true);
    expect(txtSummary).toContain('unweighted OLS; error bars not used in fit');
    await page.keyboard.press('Escape');

    // 2. Continue editing and save in the new .plotevia.json format
    await page.getByTestId('panel-tab-style').click();
    await page.getByTestId('style-chart-title').fill('Migrated Plotevia Dual Series');

    const savePromise = page.waitForEvent('download');
    await page.getByTestId('save-project-btn').click();
    const saveDl = await savePromise;
    expect(saveDl.suggestedFilename()).toMatch(/\.plotevia\.json$/);
    const savedJsonText = readFileSync((await saveDl.path())!, 'utf8');
    const savedObj = JSON.parse(savedJsonText) as Record<string, unknown>;
    expect(savedObj.schemaVersion).toBe(1);
    expect(savedObj.app).toBe('plotlab');

    // 3. Reset workspace, reload, and reopen saved .plotevia.json
    await page.getByRole('button', { name: 'New', exact: true }).click();
    await expect(page.getByTestId('style-chart-title')).toHaveValue('Experimental measurement');
    await page.waitForTimeout(1200);
    await page.reload();
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    await page.getByTestId('open-project-file-input').setInputFiles({
      name: 'migrated-project.plotevia.json',
      mimeType: 'application/json',
      buffer: Buffer.from(savedJsonText, 'utf8'),
    });
    await page.getByTestId('panel-tab-style').click();
    await expect(page.getByTestId('style-chart-title')).toHaveValue('Migrated Plotevia Dual Series');
    await page.getByTestId('panel-tab-series').click();
    await expect(page.getByText('Series (2/10)')).toBeVisible();
    await page.getByTestId('panel-tab-fit').click();
    await expect(page.getByTestId('fit-equation')).toContainText('y = 1x² + 2x + 3');

    // 4. Reject corrupt .plotlab.json and future schemaVersion without losing current work
    await page.getByTestId('open-project-file-input').setInputFiles({
      name: 'broken.plotlab.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{broken', 'utf8'),
    });
    await expect(page.getByTestId('app-toast')).toContainText('not valid JSON');
    await expect(page.getByTestId('fit-equation')).toContainText('y = 1x² + 2x + 3');

    await page.getByTestId('open-project-file-input').setInputFiles({
      name: 'future.plotevia.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...savedObj, schemaVersion: 99 }), 'utf8'),
    });
    await expect(page.getByTestId('app-toast')).toContainText('newer Plotevia');
    await expect(page.getByTestId('fit-equation')).toContainText('y = 1x² + 2x + 3');
  });

  test('Restores seeded legacy IndexedDB (db="plotlab", current & previous) seamlessly without clearing or migration', async ({
    page,
  }) => {
    const legacyCalRaw = readFileSync(LEGACY_CAL_PATH, 'utf8');
    const legacyDualRaw = readFileSync(LEGACY_DUAL_PATH, 'utf8');

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    // Seed legacy `plotlab` v1 IndexedDB directly with `current` and `previous` records
    await page.evaluate(
      async ({ currentJson, previousJson }) => {
        const req = indexedDB.open('plotlab', 1);
        await new Promise<void>((resolve, reject) => {
          req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains('workspace')) {
              req.result.createObjectStore('workspace');
            }
          };
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('workspace', 'readwrite');
            const store = tx.objectStore('workspace');
            store.put({ rawJson: currentJson, savedAt: '2026-12-02T12:30:00.000Z' }, 'current');
            store.put({ rawJson: previousJson, savedAt: '2026-12-02T11:30:00.000Z' }, 'previous');
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
          req.onerror = () => reject(req.error);
        });
      },
      { currentJson: legacyCalRaw, previousJson: legacyDualRaw },
    );

    // Reload and verify legacy `current` workspace is restored cleanly
    await page.reload();
    await expect(page.getByTestId('restored-autosave-banner')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('fit-equation')).toContainText('y = 2x + 1');
    await expect(page.getByTestId('cell-1-0')).toContainText('0.123456789012345');

    // Edit and allow autosave, then reload and verify `plotlab` DB preserved edits and `previous`
    await page.getByTestId('panel-tab-style').click();
    await page.getByTestId('style-chart-title').fill('Edited After Legacy Restore');
    await expect(page.getByTestId('autosave-status')).toHaveText('Saved locally', { timeout: 5_000 });

    await page.reload();
    await page.getByTestId('panel-tab-style').click();
    await expect(page.getByTestId('style-chart-title')).toHaveValue('Edited After Legacy Restore');

    const dbState = await page.evaluate(async () => {
      const req = indexedDB.open('plotlab', 1);
      return await new Promise<{ version: number; hasCurrent: boolean; hasPrevious: boolean }>(
        (resolve, reject) => {
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('workspace', 'readonly');
            const store = tx.objectStore('workspace');
            const gCur = store.get('current');
            const gPrev = store.get('previous');
            tx.oncomplete = () => {
              const out = {
                version: db.version,
                hasCurrent: gCur.result !== undefined,
                hasPrevious: gPrev.result !== undefined,
              };
              db.close();
              resolve(out);
            };
            tx.onerror = () => reject(tx.error);
          };
          req.onerror = () => reject(req.error);
        },
      );
    });
    expect(dbState).toEqual({ version: 1, hasCurrent: true, hasPrevious: true });

    // Restore previous seeded workspace and verify it loads intact
    await expect(page.getByTestId('restore-previous-btn')).toBeVisible();
    await page.getByTestId('restore-previous-btn').click();
    await page.getByTestId('panel-tab-series').click();
    await expect(page.getByText('Series (2/10)')).toBeVisible();
    await page.getByTestId('panel-tab-fit').click();
    await expect(page.getByTestId('fit-equation')).toContainText('y = 1x² + 2x + 3');
  });

  test('Public UI, metadata, icons, accessible labels, and modals consistently present Plotevia', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    await expect(page).toHaveTitle('Plotevia — Scientific Graphing, Beautifully Simple');
    const iconHref = await page.locator('link[rel="icon"]').getAttribute('href');
    expect(iconHref).toBe('/favicon.svg');

    const headerText = await page.locator('header').innerText();
    expect(headerText).toContain('Plotevia');
    expect(headerText).not.toMatch(/PlotLab/i);

    const openInput = page.getByTestId('open-project-file-input');
    await expect(openInput).toHaveAttribute('accept', '.json,.plotevia.json,.plotlab.json,application/json');
    await expect(openInput).toHaveAttribute('aria-label', 'Open Plotevia project file');

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('PlotLab');

    // About modal
    await page.getByRole('button', { name: 'About', exact: true }).click();
    const aboutDialog = page.getByRole('dialog');
    await expect(aboutDialog).toContainText('Plotevia v1.1.0');
    await expect(aboutDialog).toContainText('Scientific graphing, beautifully simple.');
    await expect(aboutDialog.locator('a')).toHaveCount(1);
    await expect(aboutDialog.locator('a').first()).toHaveAttribute(
      'href',
      'https://github.com/wasifibnharun/plotevia',
    );
    await page.keyboard.press('Escape');

    // Privacy modal
    await page.getByRole('button', { name: 'Privacy', exact: true }).click();
    const privacyDialog = page.getByRole('dialog');
    await expect(privacyDialog).toContainText('Plotevia runs entirely in your browser.');
    await expect(privacyDialog).toContainText('.plotevia.json');
    await expect(privacyDialog).toContainText('.plotlab.json');
    await expect(privacyDialog).toContainText('origin-scoped');
    await expect(privacyDialog).not.toContainText('PlotLab');
    await page.keyboard.press('Escape');

    // Help modal
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    const helpDialog = page.getByRole('dialog');
    await expect(helpDialog).toContainText('.plotevia.json');
    await expect(helpDialog).toContainText('.plotlab.json');
    await page.keyboard.press('Escape');

    // License modal
    await page.getByRole('button', { name: 'License', exact: true }).click();
    const licenseDialog = page.getByRole('dialog');
    await expect(licenseDialog).toContainText('Plotevia is open-source software licensed under the MIT License.');
    await page.keyboard.press('Escape');
  });
});
