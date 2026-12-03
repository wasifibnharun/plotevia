# PlotLab v1.1 - Claude audit resolution
Date: 2026-12-03. Source: `CLAUDE_AUDIT_ORIGINAL.txt` (verbatim supplied review). Status: **READY FOR BUILD AS RELEASE-CANDIDATE SCOPE**. This is a specification update, NOT evidence that any product tests pass.

## Decisions
- Accepted all 3 audit blockers: stable regression/constant-Y/repeated-X policy (D1), strict number parsing and locale/encoding (D2), safe current/previous autosave and error recovery (D3).
- Accepted 10 high-priority audit issues: precise export contract (D4), Plotly/CSP adapter and state (D5), accessible data-table equivalent (D6), honest privacy and response headers (D7), input and output ceilings/workers (D8), strict versioned schema (D9), accessible color tokens (D10), frozen M/S/DEFER scope (D11), evidence-gated agent workflow (D12), sample registry and journey fixture (D13).
- Incorporated all medium-priority changes relevant to v1: single inspector, conditional offline-after-full-load wording, local WebKit plans, 100 undo steps, sort-by-X, no plotting downsampling, mobile exports at report size, repo URL gated by real value and pinned toolchain.
- **Two safety refinements above the audit's suggested passages:** (1) an output image cap of 24 million pixels / 8192 physical pixels on either side prevents a 4000×4000×3 export from potentially consuming huge memory; (2) prior workspace snapshot captures latest **in-memory** work, not stale debounced `current`, before switching projects. Both strengthen user data protection.
- Plotly's strict bundle is **not assumed** compatible; Phase 0 checks the build's CSP and installed versions. Cloudflare `_headers` is documented for static responses. No `'unsafe-eval'` bypass.
- PlotLab is a **working name only** due to existing name usage. Keep brand references centralized; legal clearance and remote naming are owner decisions.

## External documentation consulted (for implementation guidance)
- Plotly official dist README: https://github.com/plotly/plotly.js/blob/main/dist/README.md (basic/strict bundle characteristics; actual installed API must be tested).
- `read-excel-file` npm README: https://www.npmjs.com/package/read-excel-file (browser imports and sheet APIs; verify installed version).
- Cloudflare Pages `_headers`: https://developers.cloudflare.com/pages/configuration/headers/ (headers file belongs in public/ for Vite/static assets).

## Scope lock
- PRD §4.0 is canonical: M1–M18 only are mandatory, S1–S8 optional after MUST, DEFER out of v1.
- `IMPLEMENTATION_PLAN.md` is the canonical execution order. `GEMINI_MASTER_PROMPT.md` tells the coding agent to execute without another prompt between phases.
- Release evidence is an actual tested codebase, not this pack. If agent reports success without tests, challenge that report.
