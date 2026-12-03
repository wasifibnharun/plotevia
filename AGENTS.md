# Agent Operating Instructions - PlotLab

You are implementing a real open-source software product, not a mockup or prototype screenshot. Follow these instructions for every coding task.

## Source of truth (read in this order)
1. `00_START_HERE.md`
2. `PRD.md`
3. `DESIGN_SYSTEM.md`
4. `ARCHITECTURE.md`
5. `IMPLEMENTATION_PLAN.md`
6. `QA_RELEASE_CHECKLIST.md`

If there is a conflict: (a) free/static/privacy and correctness constraints win, (b) MUST acceptance criteria win over optional nice-to-haves, (c) record any decision in docs/DECISIONS.md.

## Mandatory engineering practice
- Build functional code, not placeholders, fake AI, demo-only calculations or inert buttons.
- Make the smallest architecture that meets the product scope. Avoid microservices, server components, authentication, databases, paid APIs, telemetry and runtime CDN dependencies.
- Use React + Vite + TypeScript strict + Tailwind. Read files before editing; preserve work already present.
- Never commit credentials or user files, use lockfiles, use stable documented dependencies and verify licenses.
- Domain functions for data parsing, filtering, fitting, and project schema must be pure, typed, individually tested.
- Phase 0 implements pure parsing, golden regression tests and schema **before** visual polish. Phase 1 passes real journey A end-to-end before building the broad UI.
- Follow file byte/row/point/export size limits, CSP without unsafe-eval and network guard in all E2E. No external runtime request, paid provider or backend.
- Do not use stale npm `xlsx`; prefer pinned read-excel-file installed documented browser API. All `Plotly` user text is escaped, and Plotly zoom state must update project state.
- Do not implement least-squares with naive inversion. Show numerical warnings rather than invented answers.
- No hidden display downsampling in v1. Preserve full numeric precision, parse cells strictly, retain valid duplicate X readings, and never invent coefficients or R² on degenerate data.
- Verify new UI against actual use cases, not just a successful TypeScript compile.
- Never disable checks or conceal failures to make CI appear green.

## Autonomous workflow
- Create `TASKS.md` with **M1–M18 / S1–S8** and statuses defined in IMPLEMENTATION_PLAN. `verified` requires actual test paths and passing command output. Use named E2E specs, not just screenshots.
- Implement phases in `IMPLEMENTATION_PLAN.md` sequentially. Keep code running after each phase.
- Before moving on: run `npm run verify` and the phase-specific E2E specs; fix failures immediately. Never silently weaken an acceptance test. Follow numerical policy and autosave/recovery contract exactly.
- Use browser preview/screenshots to inspect responsive layout and interactive flows where available.
- Keep Git commits scoped to completed working phases; do not rewrite or force-push public history.
- Continue automatically until MVP release gates pass, an actual external blocker occurs, or your tool/session ends. If work stops unexpectedly, leave a precise checkpoint and next commands in TASKS.md.
- If a nonessential requirement becomes expensive, defer it transparently (with reason) to a backlog; never silently claim it was implemented.

## When to ask the human
Only for destructive actions, granting external accounts/permissions, exposing credentials, publishing to a public repo, selecting a new legally cleared product name if conflict is material, or genuinely unresolvable product ambiguity. Otherwise choose the conservative default documented in the PRD and proceed.

## Visual & UX acceptance
- No default browser styling left visible; polished dark/light experience.
- Real chart visible as soon as user selects a sample; errors have actionable recovery.
- Full keyboard flow from sample -> fit -> export; no color-only critical indicators.
- Test desktop/tablet/mobile widths; **export matches its explicit export-size preview**, title, units, legend, error bars and fit, not necessarily the on-screen plot width.

## Reporting
- Progress summaries must state what is implemented, what is tested, what remains, and actual command results.
- Final report must include real test results, screenshots, limitations, git commit info, and deployment state. Never claim GitHub push or Cloudflare deployment without evidence.
- The end state without human authorization is a **release candidate**. List branding, live URL and real-iOS verification under pending human checks. Keep `REPO_URL` hidden until real URL is set.
