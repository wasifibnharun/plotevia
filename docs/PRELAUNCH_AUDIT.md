# PlotLab v1.1 independent pre-launch engineering audit

**Release verdict — NOT READY**

**Audited December 3, 2026 on `main` at `827a97ecc3bf5012f009fe593919620ec217cde1`.**

The standard Chromium workflows pass. Independent checks reproduced three publication blockers. A quadratic fit can report zero curvature for curved data, an accepted project can become unsavable or fail to reopen, and a tab marked “autosave paused” can overwrite the previous-workspace backup.

The audit followed the frozen v1.1 requirements and defect rubric, inspected the application and tests, and ran independent probes against the production preview. The tracked worktree was clean at the end of the audit. The commit is present in the private GitHub repository, where Actions run `47059722398` passed. Cloudflare deployment and a live URL remain unverified. [Product requirements](../PRD.md) · [Architecture and data contract](../ARCHITECTURE.md) · [Release checklist](../QA_RELEASE_CHECKLIST.md)

## P0 blockers

### P0-1. Fit coefficients can disagree with the fitted curve

Fit a quadratic to X = `[-2e155, -1e155, 0, 1e155, 2e155]` and Y = `[4e10, 1e10, 0, 1e10, 4e10]`. The expected quadratic coefficient is approximately `1e-300`. The solver reports `a = 0`, `R² = 1`, and no warning, while its curve predicts approximately `4e10` at `2e155`. The intermediate `sx * sx` overflows before the coefficient is computed.

A linear fit to X = `[0, 1e100, 2e100]` and Y = `[0, 1e-250, 2e-250]` returns slope zero and `R² = 0` without warning. The true slope is `1e-350`, outside the representable range. A valid fit to X = `[-1e308, 0, 1e308]` and Y = `[-1, 0, 1]` returns zero curve samples. Near-constant Y with nonzero residuals also returned zero standard errors. [Quadratic coefficient conversion](../src/domain/numerics.ts#L590) · [Linear coefficient conversion](../src/domain/numerics.ts#L312) · [Curve sampling](../src/domain/numerics.ts#L771) · [Residual handling](../src/domain/numerics.ts#L193)

### P0-2. Accepted projects can become unsavable or fail to reopen

Import a two-column CSV with a 201-character Y header and three valid readings. The wizard accepts it, autosave turns off, and Save produces no download. Separately, an accepted 26,182,792-byte project serialized to 26,815,798 bytes and was rejected on reopen by the 25 MiB reader. The reader also accepted duplicate series IDs, which are used as keys for computed results. [Import commit](../src/features/import/ImportWizard.tsx#L238) · [Schema reference checks](../src/domain/project.ts#L169) · [Serialization](../src/domain/project.ts#L230) · [Read limit](../src/domain/project.ts#L371) · [Derived result keys](../src/app/store.ts#L48)

### P0-3. A paused tab can overwrite the previous-workspace backup

In tab A, fit calibration and load Spring. Open tab B in the same browser context, wait for “autosave paused,” and load I–V. Reading IndexedDB confirmed that `previous` changed from fitted calibration to Spring. The pause check guards writes to `current`, while workspace replacement writes `previous` directly. Restore Previous also ignores the result of its backup write. [Web Lock](../src/app/store.ts#L201) · [Workspace replacement](../src/app/store.ts#L366) · [Restore Previous](../src/app/store.ts#L402) · [Current autosave guard](../src/app/store.ts#L602)

## P1 issues

### P1-1. Chart state can misrepresent the data or omit the entire figure

Enable log X on positive readings and edit an X value to zero. The log plot drops that point while the fit reports three used. Setting only X min to `2` saves the bound, while Chromium, Firefox, and WebKit continued to autorange below zero. With **50,001** valid readings, PlotLab computes the fit, displays an empty figure preview, and leaves SVG download enabled. [Log filtering](../src/features/chart/plotlyAdapter.ts#L209) · [Manual range conversion](../src/features/chart/plotlyAdapter.ts#L145) · [Fit computation order](../src/app/store.ts#L48) · [Export control](../src/features/export/ExportDialog.tsx#L321)

### P1-2. A supported export size clips the title

Set the title to 120 uppercase `W` characters and export at Custom **300 × 300**. The preview visibly clips the title. The title measured about **478 px wide** in the downloaded **300 px** SVG, extending roughly 89 px beyond each side. The passing fidelity spec checks string presence, which cannot detect clipping. [Title wrapping](../src/features/chart/plotlyAdapter.ts#L344) · [Existing SVG assertions](../e2e/export-fidelity.spec.ts#L51) · [Local audit screenshot](../test-results/independent-audit/custom-export-title.png)

### P1-3. Import and export can lose scientific provenance

An unterminated quoted CSV field spanning two input records produced a commit-ready preview with two valid rows, one excluded row, and no parser error. A two-sheet XLSX preserved `1.2345678901234567` and diagnosed the date and boolean, but converted `#DIV/0!` to an empty cell. With a metadata row and header before the data, CSV export labeled input rows 3–5 as 1–3 and reassigned those numbers after sorting. An excluded row with valid X `-2` exported that value as text with a leading apostrophe. [CSV parse acceptance](../src/features/import/importService.ts#L62) · [Worker parse acceptance](../src/features/import/importWorker.ts#L72) · [XLSX normalization](../src/features/import/importWorker.ts#L106) · [Source row assignment](../src/domain/validation.ts#L88) · [CSV output](../src/domain/csv.ts#L53)

### P1-4. Invalid asymmetric uncertainty still draws an error bar

For uncertainty pairs `(1, blank)`, `(1, 2)`, `(blank, blank)`, and `(-1, 1)`, all four points were retained, as required. Chromium drew four SVG error-bar paths, including a cap for the fully missing pair and partial bars for invalid pairs. The omission count and figure describe different behavior. [Uncertainty validation](../src/domain/validation.ts#L135) · [Plotly error arrays](../src/features/chart/plotlyAdapter.ts#L274)

### P1-5. Import resource and cancellation controls are incomplete

Source inspection shows that XLSX reads all sheets before applying matrix limits and that the 10 MiB compressed-file cap leaves expanded workbook size unbounded. A pre-aborted request reaches cleanup before its timer is initialized. Escape closes the wizard without calling its cancellation handler. These resource risks are source-confirmed. The audit did not induce browser memory exhaustion. [Worker allocation order](../src/features/import/importWorker.ts#L100) · [Abort ordering](../src/features/import/importService.ts#L89) · [Wizard cancellation](../src/features/import/ImportWizard.tsx#L124) · [Escape handler](../src/App.tsx#L93)

### P1-6. Keyboard focus and undo fall short of the interaction contract

On mobile, open Export with the keyboard and press Shift+Tab from Close. Focus moves to **Clear browser data** behind the dialog. Escape fails to restore focus to Export. Zoom in measures 36 px high against the specified 44 px mobile minimum. On desktop, typing ` ABC` into the chart title, leaving the field, then pressing Undo leaves ` AB`. A single text edit consumes multiple history entries. [Export focus setup](../src/features/export/ExportDialog.tsx#L48) · [Chart toolbar](../src/features/chart/ChartFigure.tsx#L88) · [Chart title commits](../src/features/chart/StylePanel.tsx#L105)

### P1-7. Cross-browser release checks fail under the production CSP

Firefox rendered and exported in direct smoke testing, but logged a blocked eval probe from the initial bundle. The installed Zod code documents the probe and a `jitless` switch. WebKit intermittently failed to read the Journey B CSV and repeatedly failed that import step in the mobile axe spec. Direct WebKit imports succeeded with both a file path and in-memory bytes. The underlying WebKit cause remains unisolated. [Installed Zod probe](../node_modules/zod/v4/core/util.js#L218) · [CSP and console checks](../e2e/fixtures.ts#L31) · [Journey B import](../e2e/journey-b.spec.ts#L16) · [Mobile axe import](../e2e/a11y-axe.spec.ts#L56) · [Local serial retry evidence](../test-results/webkit-retry/)

### P1-8. The static distribution omits bundled license notices

The lockfile lists permissive runtime licenses, and the repository has an MIT license. The generated `dist` contains no license or notices file. The emitted Plotly asset also omits the notice from the installed package. The in-app License dialog lists license names. Include applicable copyright and permission texts in the deployable artifact and verify their presence in CI. [Application license](../LICENSE) · [Installed Plotly license](../node_modules/plotly.js-basic-dist-min/LICENSE) · [License dialog](../src/components/InfoModal.tsx#L97) · [Local build artifact](../dist/)

## P2 improvements

- Update the README with PowerShell commands for installing browsers and running the cross-browser matrix. The current `ALL_BROWSERS=1` example uses POSIX shell syntax. [README verification instructions](../README.md#L78)
- Add the Open Graph image specified in the release plan after the public branding decision. The page supplies title, description, and type metadata. [Page metadata](../index.html#L7) · [Release plan](../IMPLEMENTATION_PLAN.md)

## Testing assessment

| Check | Observed result |
|---|---|
| Local verification | `npm run verify` passed lint, strict typecheck, **35/35 unit tests**, build, and artifact checks. The first sandboxed run stopped at Windows `spawn EPERM`. The unrestricted rerun passed. |
| Chromium | **12/12** across all eight named specs. Journey A verified the calibration fit. Journey B verified six used and three excluded readings. Recovery, keyboard actions, offline-after-load, and the existing serious/critical axe assertions passed. Independent probes rendered five series and found no page-wide overflow on the fresh workspace at **390, 768, 1366, and 1920 px** in either theme. |
| Firefox | **0/12** under the full gate, with CSP console failures and reload header assertions. Direct smoke confirmed first render, fit, Save, and SVG download. The header assertion failures do not establish that the initial HTTP response lacked the CSP. |
| WebKit | **10/12** in the initial installed-browser run. A serial repeat of the two affected specs, including the desktop and mobile axe variants, passed **3/6**. A direct smoke import passed with both file-path and in-memory input. |
| GitHub Actions | Run `47059722398` for the audited commit reports success for `npm ci`, `npm run verify`, the deployed-headers artifact assertions, and Chromium E2E. The repository remains private. |
| Privacy and dependencies | `npm audit` and `npm audit --omit=dev` each reported **0 known advisories**. Built `_headers` matched `public/_headers` and excluded `unsafe-eval`. The build had no source maps or root `404.html`. Chromium checks and independent guarded probes observed no third-party dataset requests. A targeted history scan found no matching common private-key or token patterns. |

The suite covers ordinary regression goldens, conditioning thresholds, strict numeric grammar, project round trips, and standard browser journeys. Its most consequential coverage gaps are real XLSX fixtures, extreme numeric scales, two-tab and quota-failure recovery, export geometry, and natural tab order. The keyboard spec uses scripted focus for several transitions. The shared network fixture observes and reports requests after the test, despite saying it blocked them, and only checks the root document’s headers. The current task ledger overstates several MUST verifications. [Unit tests](../src/test/) · [Keyboard spec](../e2e/keyboard-flow.spec.ts#L14) · [Network fixture](../e2e/fixtures.ts#L11) · [Task ledger](../TASKS.md#L9)

Source review confirmed a browser-only React/Vite app with Zustand state, pure domain modules, and localized error boundaries. Recovery still needs an injected-crash test. The boundary reads the current store object when asked to download a snapshot, and the shell boundary sits inside `App` beneath its hooks. The audit did not demonstrate a last-known-good download after an injected crash. Real assistive-technology use, physical iOS Safari, Cloudflare response headers and analytics settings, and branding clearance remain unverified. [App boundary placement](../src/App.tsx#L104) · [Recovery download](../src/components/ErrorBoundary.tsx#L32)

### Visual evidence

These screenshots were captured during the audit. They are local artifacts under the Git-ignored `test-results/` directory and may be unavailable in a fresh checkout. [390 px dark workspace](../test-results/independent-audit/workspace-390-dark.png) · [1366 px light workspace](../test-results/independent-audit/workspace-1366-light.png) · [Clipped custom export](../test-results/independent-audit/custom-export-title.png)

## Optimization assessment

1. **Enforce workload limits before expensive work.** The 50,001-point probe confirms the fit runs before the ceiling is enforced. Measure success as zero fit and figure-render calls above the configured budget. For XLSX, measure bounds on expanded bytes and decoded cells before data reaches the editor.
2. **Retain the current render budget.** Three headless Chromium runs at 1366 × 768 measured **305–347 ms** from 5,000-row import commit to visible SVG points and **155–171 ms** from selecting Linear to a visible fit trace. The 1,000 ms redraw target passed every run. Recheck the same scenario after fixing the limits.
3. **Retain the current bundle budget.** Measured gzip sizes were **152.03 KiB** for initial JS, **372.57 KiB** for lazy Plotly, and **22.88 KiB** for the import worker. Initial JS clears the documented budget. The current measurements support keeping the renderer and stack. [Repository performance baseline](PERFORMANCE.md)

## Consolidated Gemini remediation brief

Work from the audited commit within the frozen v1.1 scope. Keep the static, zero-cost, browser-only architecture and strict CSP. Add regression tests for reproduced failures before changing behavior.

1. **Scientific correctness.** Preserve centered OLS and QR, use scale-safe coefficient conversion and sampling, and keep the curve, equation and summaries consistent. An unrepresentable result requires an explicit numerical-range diagnosis.
2. **Project integrity and recovery.** Validate proposed state and enforce compatible read/write limits. Reject ambiguous IDs. Ensure that all browser-storage writes respect writer ownership and that failures preserve the last recoverable work.
3. **Import, plotting and exports.** Reject structural CSV errors, preserve provenance and XLSX cell diagnostics, bound workbook parsing, enforce plot/fit ceilings early, revalidate log domains after mutations, and test image geometry at supported sizes.
4. **Accessibility, compatibility and release evidence.** Fix modal focus, touch targets, text undo, Firefox CSP behavior and the WebKit import failure. Package the dependency notices, enforce the network fixture, and rerun clean installation, build, and browser gates. Update the evidence ledger and release report for the fixed commit.

The standalone prompt contains every P0/P1 reproduction, testable acceptance criteria, and PowerShell commands. [Gemini remediation prompt](../GEMINI_REMEDIATION_PROMPT.md)

**Do not proceed to public deployment.** Clear the P0 and P1 findings, rerun the release gates on the fixed commit, and complete the owner checks for branding, publication authorization, the live site, and physical iOS Safari before publishing.

---

## Remediation Verification Addendum (2026-12-03, Branch `refactor/plotevia-rebrand`)

All 3 P0 blockers (`P0-1..3`) and 8 P1 findings (`P1-1..8`) above were reproduced with automated regression tests and resolved across four scoped commits on `refactor/plotevia-rebrand`:

| Finding | Commit | Verification Evidence | Status |
|---|---|---|---|
| **P0-1** (Extreme-scale OLS, underflow, `±1e308` curve clamp, constant-Y SEs) | `fbea02a` | `src/test/numerics.test.ts` (`1e155`, subnormal `numeric-range`, `±1e308`, near-constant SEs) | **Resolved & verified** |
| **P0-2** (Header/name bounds, duplicate ID rejection, 25 MiB compact fallback, pre-commit check) | `fbea02a` | `src/test/schema.test.ts`, `src/test/import.test.ts` | **Resolved & verified** |
| **P0-3** (Paused multi-tab IDB write gating, `snap.ok` guard, pagehide conditional flush) | `fbea02a` | `e2e/autosave-recovery.spec.ts` (`P0-3: Paused second tab cannot overwrite IndexedDB...`) | **Resolved & verified** |
| **P1-1** (Pre-OLS 50k cap, log axis auto-revert, one-sided bounds, SVG/PNG cap disable) | `6a536d7` | `src/test/plotlyAdapter.test.ts`, `e2e/release-hardening.spec.ts` | **Resolved & verified** |
| **P1-2** (Long unspaced title wrapping & `300×300` export scaling) | `6a536d7` | `e2e/export-fidelity.spec.ts` (`120`-char title at `300×300`) | **Resolved & verified** |
| **P1-3** (Malformed CSV quote rejection, 1-based row provenance, formula-safe numeric CSV) | `de03506` | `src/test/import.test.ts`, `src/test/csvExport.test.ts`, `e2e/release-hardening.spec.ts` | **Resolved & verified** |
| **P1-4** (Companion asymmetric error-bar trace; partial invalid bars omit cleanly) | `6a536d7` | `src/test/numerics.test.ts`, `e2e/release-hardening.spec.ts` | **Resolved & verified** |
| **P1-5** (`<c t="e">` `#DIV/0!` preservation, 500-entry/50 MiB ZIP cap, lazy sheet read, worker abort) | `de03506` | `tests/fixtures/scientific-workbook.xlsx`, `src/test/import.test.ts`, `e2e/release-hardening.spec.ts` | **Resolved & verified** |
| **P1-6** (`useDialogFocus` trap/restore, >=44 px mobile targets, coalesced text undo, outer `ErrorBoundary`) | `1de5f8d` | `e2e/release-hardening.spec.ts` (mobile `390×844` trap/restore & `Zoom in`/`Import` sizing; single-step title undo) | **Resolved & verified** |
| **P1-7** (`z.config({ jitless: true })` Firefox CSP, WebKit buffer CSV fixture, active `page.route` guard, non-304 CSP check) | `1de5f8d` | `$env:ALL_BROWSERS='1'; npx playwright test` (**63/63 passed**: 21 Chromium, 21 Firefox, 21 WebKit) | **Resolved & verified** |
| **P1-8** (Build-time `dist/LICENSE.txt` & `dist/THIRD_PARTY_NOTICES.txt` across all 18 runtime deps + `InfoModal` links + CI/verify checks) | `1de5f8d` | `scripts/verify.mjs` + `.github/workflows/ci.yml` + `npm run verify` | **Resolved & verified** |

### Remaining Owner / External Checks (Unverified Here)
- **Human branding / GitHub rename:** Remote `origin` (`wasifibnharun/plot-lab`) has not been renamed, merged to `main`, or pushed (`REPO_URL` remains `null`).
- **Live deployment & remote CI:** Not deployed to Cloudflare Pages and not pushed to trigger GitHub Actions CI.
- **Physical iOS Safari:** Verified on Playwright WebKit desktop/mobile-390 (`21/21` passing), but physical iOS Safari hardware testing requires human verification.
