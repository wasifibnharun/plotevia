import { test, expect } from './fixtures';

test.describe('Autosave & Recovery Contract', () => {
  test('Reload restores current; <1s pre-debounce New snapshots in-memory work into previous', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    // 1. Edit & wait >1s debounce -> reload restores `current`
    await page.getByTestId('panel-tab-style').click();
    await page.getByTestId('style-chart-title').fill('Saved Across Reload');
    await expect(page.getByTestId('autosave-status')).toHaveText('Saved locally', { timeout: 5_000 });

    await page.reload();
    await expect(page.getByTestId('restored-autosave-banner')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('panel-tab-style').click();
    await expect(page.getByTestId('style-chart-title')).toHaveValue('Saved Across Reload');

    // 2. Edit & IMMEDIATELY (<300ms, before 1s debounce) click New -> snapshots latest in-memory work to `previous`
    await page.getByTestId('style-chart-title').fill('Pre-Debounce In-Memory Title');
    await page.getByRole('button', { name: 'New', exact: true }).click();

    await expect(page.getByTestId('style-chart-title')).toHaveValue('Experimental measurement');
    await expect(page.getByTestId('restore-previous-btn')).toBeVisible();

    await page.getByTestId('restore-previous-btn').click();
    await expect(page.getByTestId('style-chart-title')).toHaveValue('Pre-Debounce In-Memory Title');
  });

  test('Corrupt current autosave is preserved (not deleted) and offers raw download / try previous', async ({
    page,
  }) => {
    // Deterministically add 50 ms latency to `'previous'` IDB transaction completion
    // so the Linux CI timing window between New click and corrupt IDB write is always covered.
    await page.addInitScript(() => {
      const origPut = IDBObjectStore.prototype.put;
      const slowTxs = new WeakSet<IDBTransaction>();
      IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
        if (key === 'previous' && this.transaction) {
          slowTxs.add(this.transaction);
        }
        return origPut.call(this, value, key);
      };
      const origAddEventListener = IDBTransaction.prototype.addEventListener;
      IDBTransaction.prototype.addEventListener = function (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions,
      ) {
        if (type === 'complete' && typeof listener === 'function') {
          const wrapped: EventListener = (ev) => {
            if (slowTxs.has(this)) {
              window.setTimeout(() => listener.call(this, ev), 50);
            } else {
              listener.call(this, ev);
            }
          };
          return origAddEventListener.call(this, type, wrapped, options);
        }
        return origAddEventListener.call(this, type, listener as EventListener, options);
      };
    });

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await page.getByTestId('panel-tab-style').click();
    await page.getByTestId('style-chart-title').fill('Valid Backup Before Corruption');
    await expect(page.getByTestId('autosave-status')).toHaveText('Saved locally', { timeout: 5_000 });

    await page.getByRole('button', { name: 'New', exact: true }).click();
    await expect(page.getByTestId('style-chart-title')).toHaveValue('Experimental measurement');
    await expect(page.getByTestId('restore-previous-btn')).toBeVisible();
    await expect(page.getByTestId('autosave-status')).toHaveText('Saved locally', { timeout: 5_000 });

    // Corrupt `current` directly in IndexedDB
    await page.evaluate(async () => {
      const req = indexedDB.open('plotlab', 1);
      await new Promise<void>((resolve, reject) => {
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('workspace', 'readwrite');
          tx.objectStore('workspace').put({ rawJson: '{corrupt-autosave', savedAt: new Date().toISOString() }, 'current');
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    });

    await page.reload();
    await expect(page.getByRole('heading', { name: /Autosaved workspace could not be loaded/i })).toBeVisible();
    await expect(page.getByTestId('download-raw-autosave-btn')).toBeVisible();
    await expect(page.getByTestId('try-previous-autosave-btn')).toBeVisible();
    await expect(page.getByTestId('start-fresh-corrupt-btn')).toBeVisible();

    // Confirm corrupt payload was preserved verbatim in IndexedDB after reload
    const persistedRaw = await page.evaluate(async () => {
      const req = indexedDB.open('plotlab', 1);
      return await new Promise<string | null>((resolve, reject) => {
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('workspace', 'readonly');
          const g = tx.objectStore('workspace').get('current');
          tx.oncomplete = () => {
            const val = g.result as { rawJson?: string } | undefined;
            db.close();
            resolve(val?.rawJson ?? null);
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    });
    expect(persistedRaw).toBe('{corrupt-autosave');

    // Download raw autosave verifies exact corrupt payload is preserved
    const dlPromise = page.waitForEvent('download');
    await page.getByTestId('download-raw-autosave-btn').click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toContain('corrupt-autosave');

    // Recover from previous valid snapshot
    await page.getByTestId('try-previous-autosave-btn').click();
    await page.getByTestId('panel-tab-style').click();
    await expect(page.getByTestId('style-chart-title')).toHaveValue('Valid Backup Before Corruption');
  });

  test('Blocked IndexedDB warns visibly without crashing and still exports SVG', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', {
        configurable: true,
        get() {
          throw new DOMException('IndexedDB blocked by test', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('autosave-error-banner')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('autosave-error-banner')).toContainText('Autosave is off');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    await page.getByTestId('topbar-export-btn').click();
    const dlPromise = page.waitForEvent('download');
    await page.getByTestId('export-svg-btn').click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toMatch(/\.svg$/);
  });

  test('P0-3: Paused second tab cannot overwrite IndexedDB previous or current backup', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('main-plotly-chart').locator('svg.main-svg').first()).toBeVisible({
      timeout: 15_000,
    });

    // Tab A fits Calibration then loads Spring -> `previous` now holds fitted Calibration
    await page.getByTestId('fit-kind-linear').click();
    await page.getByTestId('panel-tab-data').click();
    await page.getByTestId('load-example-spring').click();
    await expect(page.getByTestId('autosave-status')).toHaveText('Saved locally', { timeout: 5_000 });

    // Open Tab B in same browser context -> must enter "autosave paused"
    const tabB = await context.newPage();
    await tabB.setViewportSize({ width: 1366, height: 768 });
    await tabB.goto('/');
    await expect(tabB.getByTestId('multitab-warning-banner')).toBeVisible({ timeout: 10_000 });
    await expect(tabB.getByTestId('autosave-status')).toHaveText('Autosave paused');

    // Tab B replaces workspace with I-V noisy -> must NOT touch IndexedDB `previous` or `current`
    await tabB.getByTestId('panel-tab-data').click();
    await tabB.getByTestId('load-example-iv-noisy').click();
    await tabB.waitForTimeout(1200);

    // Tab B clicks Restore previous workspace -> must NOT overwrite IndexedDB `previous`
    if (await tabB.getByTestId('restore-previous-btn').isVisible()) {
      await tabB.getByTestId('restore-previous-btn').click();
    }

    const dbSnapshot = await page.evaluate(async () => {
      const req = indexedDB.open('plotlab', 1);
      return await new Promise<{ currentName: string; previousName: string; previousFit: string }>(
        (resolve, reject) => {
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('workspace', 'readonly');
            const store = tx.objectStore('workspace');
            const gCur = store.get('current');
            const gPrev = store.get('previous');
            tx.oncomplete = () => {
              const curProj = JSON.parse((gCur.result as { rawJson: string }).rawJson);
              const prevProj = JSON.parse((gPrev.result as { rawJson: string }).rawJson);
              db.close();
              resolve({
                currentName: curProj.name,
                previousName: prevProj.name,
                previousFit: prevProj.series[0]?.fit?.kind ?? 'none',
              });
            };
            tx.onerror = () => reject(tx.error);
          };
          req.onerror = () => reject(req.error);
        },
      );
    });

    expect(dbSnapshot.currentName).toBe('Nonlinear spring response');
    expect(dbSnapshot.previousName).toBe('Load-cell calibration');
    expect(dbSnapshot.previousFit).toBe('linear');
    await tabB.close();
  });
});
