# Changelog

All notable changes to Plotevia are documented in this file.

## [1.1.0] — 2026-12-03

### Added
- **Plotevia Brand & Visual Identity:** Introduced the Plotevia brand (`Scientific graphing, beautifully simple.`), custom vector logo/favicon (`public/logo.svg`, `public/favicon.svg`), touch icon (`public/apple-touch-icon.png`), Open Graph preview card (`public/og-card.png`), configured public repository link (`REPO_URL`), and `.plotevia.json` project exports.
- **Bounded XLSX Inspection & Diagnostics:** Added ZIP entry (`≤ 500`) and streaming inflated-byte (`≤ 50 MiB`) guards in `src/features/import/xlsxSafe.ts`, lazy single-sheet parsing via `read-excel-file`, and preservation of `<c t="e">` formula errors (`#DIV/0!`, etc.).
- **Source Row Provenance:** Tracked original 1-based input row numbers across table additions, deletions, X-sorting, Plotly hover tooltips, and long-format CSV exports.
- **Accessibility & Modal Focus Management:** Added `Tab`/`Shift+Tab` trapping and `Escape` focus restoration via `useDialogFocus`, coalesced single-step undo for consecutive edits in the same text field, `≥ 44×44 px` mobile touch targets, and an outer shell `ErrorBoundary`.
- **Distributed License & Third-Party Notices:** Generated `dist/LICENSE.txt` and `dist/THIRD_PARTY_NOTICES.txt` automatically at build time and linked them from the License modal.

### Fixed
- **Numerical Edge Cases:** Hardened extreme-scale (`1e155`) linear/quadratic OLS arithmetic, subnormal `numeric-range` underflow diagnosis, `±1e308` fit-curve endpoint clamping, and near-constant `Y` standard error guards.
- **Schema & Size Safeguards:** Enforced header/name/title/unit bounds, duplicate table/series ID rejection in `PlotLabProjectSchema`, and compact JSON fallback for projects approaching the `25 MiB` limit.
- **Autosave Concurrency & Multi-Tab Safety:** Serialized IndexedDB mutations with a FIFO queue (`storage.ts`), synchronously transitioned `autosaveStatus` to `'saving'` on workspace replacement before snapshotting `'previous'`, guarded paused secondary tabs from overwriting IndexedDB backups, and prevented `pagehide`/`visibilitychange` flushes during idle or corrupt-recovery states.
- **Graph & Export Fidelity:** Enforced the `50,000`-point cap prior to OLS fitting and across both SVG and PNG exports, honored one-sided manual axis bounds, auto-reverted `log` axes to `linear` on invalid `≤ 0` data mutations, wrapped long unspaced titles inside narrow exports (`300×300`), and omitted partial invalid asymmetric error bars cleanly.
- **Cross-Browser & CSP Compatibility:** Configured `z.config({ jitless: true })` so Zod runs cleanly without `eval` probes under strict Firefox CSP headers, eliminated cross-origin/non-GET leaks via an active Playwright `page.route` guard, and verified full parity across Chromium, Firefox, and WebKit.

### Compatibility
- Full backward compatibility preserved for legacy `.plotlab.json` (`schemaVersion: 1`, `app: "plotlab"`) project files and existing browser `plotlab` IndexedDB workspaces (`current` and `previous` recovery keys).
