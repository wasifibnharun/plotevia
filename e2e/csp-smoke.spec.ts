import { test, expect } from './fixtures';

test('Phase 0 CSP smoke spike: plotly.js-basic-dist-min renders under script-src self without unsafe-eval', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('csp-smoke-status')).toHaveText('ready', { timeout: 15_000 });
  const svgCount = await page.getByTestId('csp-smoke-plot').locator('svg.main-svg').count();
  expect(svgCount).toBeGreaterThan(0);
});
