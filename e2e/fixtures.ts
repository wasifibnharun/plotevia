import { test as base, expect } from '@playwright/test';

export const test = base.extend<{ networkGuard: void }>({
  networkGuard: [
    async ({ page, baseURL }, use) => {
      const origin = new URL(baseURL ?? 'http://127.0.0.1:4173').origin;
      const violations: string[] = [];
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      let sawCspDocumentResponse = false;

      await page.route('**/*', async (route) => {
        const req = route.request();
        const url = req.url();
        if (url.startsWith('data:') || url.startsWith('blob:')) {
          await route.continue();
          return;
        }
        let reqOrigin: string;
        try {
          reqOrigin = new URL(url).origin;
        } catch {
          violations.push(`Unparseable request URL: ${url}`);
          await route.abort('blockedbyclient');
          return;
        }
        if (reqOrigin !== origin) {
          violations.push(`Cross-origin request blocked by guard: ${req.method()} ${url}`);
          await route.abort('blockedbyclient');
          return;
        }
        if (req.method() !== 'GET') {
          violations.push(`Non-GET request blocked by guard: ${req.method()} ${url}`);
          await route.abort('blockedbyclient');
          return;
        }
        await route.continue();
      });

      page.on('response', (res) => {
        if (res.url() === `${origin}/` && res.status() !== 304) {
          sawCspDocumentResponse = true;
          const csp = res.headers()['content-security-policy'] ?? '';
          if (!csp.includes("script-src 'self'")) {
            violations.push(`Missing strict script-src 'self' CSP header: ${csp}`);
          }
          if (/unsafe-eval/i.test(csp)) {
            violations.push(`Forbidden unsafe-eval in CSP header: ${csp}`);
          }
        }
      });

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });

      page.on('pageerror', (err) => {
        pageErrors.push(err.message);
      });

      await use();

      expect(
        sawCspDocumentResponse,
        'Expected a non-304 document response with strict CSP header',
      ).toBe(true);
      expect(violations, `Network/CSP guard violations:\n${violations.join('\n')}`).toEqual([]);
      expect(pageErrors, `Uncaught page errors:\n${pageErrors.join('\n')}`).toEqual([]);
      expect(consoleErrors, `Console errors:\n${consoleErrors.join('\n')}`).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
