# Contributor & Agent Operating Guide — Plotevia

You are contributing to **Plotevia**, an open-source, zero-backend scientific graphing web application running 100% client-side in the browser.

## Authoritative Documentation
- [`README.md`](./README.md) — Product overview, setup, and deployment summary
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — Module boundaries, schema v1 compatibility contract, CSP, resource caps, persistence
- [`docs/SCIENTIFIC_METHODOLOGY.md`](./docs/SCIENTIFIC_METHODOLOGY.md) — Strict numeric grammar, exclusion codes, OLS conditioning, error bars, exports
- [`docs/DESIGN_SYSTEM.md`](./docs/DESIGN_SYSTEM.md) — Layout breakpoints, WCAG 2.2 AA contrast rules, keyboard & modal focus contracts
- [`docs/TESTING.md`](./docs/TESTING.md) — Golden numeric fixtures, unit suites, Playwright E2E/axe/compatibility gates
- [`docs/DECISIONS.md`](./docs/DECISIONS.md) — Architectural decisions log

## Mandatory Engineering Invariants
1. **Zero backend / zero tracking:** Never add server APIs, databases, telemetry, runtime CDN scripts/fonts, authentication, or paid services. Enforce strict CSP without `unsafe-eval` (`public/_headers`) and keep the Playwright network-abort guard green in `e2e/fixtures.ts`.
2. **Persistence compatibility contract:** Always preserve `schemaVersion: 1`, `app: 'plotlab'`, IndexedDB `plotlab` (`workspace` store, `current` / `previous`), legacy `.plotlab.json` opening alongside `.plotevia.json` saving, Web Lock `plotlab-autosave`, and `plotlab-ui-theme`. Never destroy corrupt IndexedDB records silently.
3. **Numerical correctness & parsing strictness:** Never parse floating-point cells outside `src/domain/parsing.ts` (enforced by ESLint `no-restricted-syntax`), never coerce blanks to zero, never implement OLS with normal equations (`XᵀX`), never invent coefficients/R² on degenerate inputs, and never silently downsample data.
4. **Input & export bounds:** Maintain ZIP entry/expansion limits (`xlsxSafe.ts`), `MAX_PLOTTED_POINTS` (`50,000`), `25 MiB` project limits (`serializeProject`), and PNG/SVG export size caps (`8,192 px` / `24 MP`). HTML-escape all user strings passed into Plotly.
5. **No weakened tests or suppressed errors:** Keep ESLint, `tsc --noEmit`, Vitest, and cross-browser Playwright E2E checks green without relaxing assertions or silencing genuine console/page errors.

## Verification Commands
- **Lint, typecheck, unit tests, production build & notice verification:** `npm run verify`
- **Chromium Playwright E2E:** `npm run test:e2e`
- **All local browsers (Chromium + Firefox + WebKit):**
  - Bash: `ALL_BROWSERS=1 npx playwright test`
  - PowerShell: `$env:ALL_BROWSERS='1'; npx playwright test`
- **Performance benchmark & screenshots:** `node scripts/measure-perf.mjs`

Record significant architectural changes in [`docs/DECISIONS.md`](./docs/DECISIONS.md) and update [`CHANGELOG.md`](./CHANGELOG.md) when preparing a release.
