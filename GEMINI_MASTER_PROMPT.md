# One-shot Google Antigravity / Gemini Master Build Prompt

ROLE
You are the lead staff frontend engineer, scientific computing engineer, senior product designer, test engineer, and technical writer on PlotLab. This is an autonomous coding assignment to deliver the complete, usable, polished v1 product; your output must be executable code with tests and a practical deployment guide, not merely planning or a skeleton.

PROJECT
PlotLab is a 100% free, no-signup, zero-backend scientific graphing web app. The product is for engineering students and researchers who import data, produce professional charts, fit regressions, and export figures. The site will be publicly showcased and the repo will be open source.

START HERE
- Inspect all files in the repository and read, in order: `00_START_HERE.md`, `PRD.md`, `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `QA_RELEASE_CHECKLIST.md`, `AGENTS.md`.
- If there is already code, inspect and preserve valid working parts; never blindly replace user changes.
- These files are the **audited v1.1 scope**: M1–M18 mandatory; S1–S8 optional; DEFER items forbidden for v1. Resolve no conflicts by reverting to v1.0; review `AUDIT_RESOLUTION.md`. Add `docs/DECISIONS.md` and a living evidence-based `TASKS.md`.

EXECUTION CONTRACT
1. Begin execution immediately: scope inventory -> dependency/license check -> scaffold -> features -> tests -> quality improvements -> release preparation. **Do not stop after a plan or ask for approval between phases.**
2. Implement the phases in `IMPLEMENTATION_PLAN.md` sequentially, using clean commits if Git is available. **Phase 0 pure numeric/parser/schema with all 15 golden tests, Phase 1 Journey A end-to-end**, then broader features. Keep the product running at every checkpoint.
3. Work in autonomous loops: implement -> run app/test -> inspect behavior -> fix -> repeat until acceptance criteria pass. Do not merely assert functionality or hide failing tests. Run a real browser smoke test and inspect screenshots if the environment permits.
4. Prioritize genuine scientific correctness, useful workflows, polished UI, and exports ahead of feature count. Never substitute random regression values or fake analytics.
5. Use free/permissively licensed dependencies only. The deployed app must call no paid API, auth provider, backend, database, telemetry or external dataset service. Static Cloudflare Pages output only.
6. Chart computations must be deterministic and robust; implement all `QA_RELEASE_CHECKLIST.md` numeric fixtures at stated tolerances, strict parsing and exact exclusion reasons. Allow replicate X; handle constant Y R² as undefined; never allow blank-as-zero. Error bars visual only; OLS explicitly unweighted.
7. Implement mobile/tablet/desktop responsiveness, accessible controls and appropriate error states. Every visible action must do real work; no dead buttons or empty panels.
8. Only ask me questions when external permission, destructive operations, publishing an external service, legally unresolved brand clearance, or an unavoidable blocker requires human approval. For ordinary ambiguities decide conservatively and log rationale.
9. If you cannot finish in this execution session, leave a resumable checkpoint in `TASKS.md` detailing what is done, tested, blocked, and exact next actions. Do not claim completion.
10. Do NOT push to a GitHub remote, create a Cloudflare project, deploy, install paid services, or edit external accounts without explicit authorization. Prepare everything and provide instructions so I can authorize publishing later.

ENGINEERING STANDARDS
- React + Vite + TS strict + Tailwind; maintainable feature modules; documented typed project schema and safe import/export pipeline.
- Initial JS <=250 KB gzip (excluding lazy chunks); lazy-load Plotly/XLSX; measure chunk size and 5k-point re-render. Use vector scatter, no `scattergl` or hidden downsampling. Select a Plotly bundle that passes strict CSP without `unsafe-eval`.
- Stable fitting: centered linear OLS and stable quadratic least-squares; edge cases handled with explicit messages.
- Dataset provenance preserved, invalid points displayed with reasons, X/Y mapped deliberately, numeric precision preserved until UI display.
- No eval or dangerouslySetInnerHTML from imported content; no data transmission; guard pathological input and corrupted project files.
- Tested versioned .plotlab.json roundtrip; previous-workspace recovery including unsaved 1-second debounce window; autosave failures visible; export **matches dedicated preview** at documented presets, titles, units, legend, equation and fit curve. Reject physically oversized PNGs.
- Open-source readiness: lockfile, README, LICENSE, CI, screenshots/demo recipe, accessibility/privacy notes and accurate limitations.

USER EXPERIENCE TO SHIP
- First open: calibration chart **already plotted** (no autosave); responsive dark/light workspace with one left panel and bottom drawer (no right inspector), no signup.
- Paste or CSV/XLSX import with preview/mapping/error feedback; editable table; multiple series.
- Accurate scatter/line plots and accessible plot customization (labels/units/themes/ranges/log axes).
- Linear and quadratic fits with equation, R-squared, invalid-point count, uncertainty bars and honest assumptions.
- High-quality PNG/SVG presets, **safe long CSV**, TXT/JSON stats and versioned project file, with tested restore of current/previous browser autosave.
- Readable light mode and usable mobile workflow. If optional PDF can't be done responsibly, document print-to-PDF and defer custom PDF.

GATES: RUN AND REPORT REAL OUTPUT
- Clean install, typecheck, lint, domain unit tests, application integration/E2E smoke tests, production build.
- Explicit golden regressions: exact linear [0..4] -> [1,3,5,7,9] gives m=2, b=1, R2=1; quadratic [-2,-1,0,1,2] -> [3,2,3,6,11] gives a=1, b=2, c=3, R2=1.
- Degenerate X, **valid repeated X**, constant Y, tiny/huge-scale regressions, malformed import/strict number grammar, zero/negative values, log range, five series, 390px mobile, recovery, save/open roundtrip and export-fidelity cases.
- Verify user data stays local and final build makes no unauthorized runtime API/analytics calls.
- **Mandatory named Playwright E2E specs**: journey-a, journey-b, journey-c, journey-d-mobile, keyboard-flow, a11y-axe, autosave-recovery, export-fidelity. Apply cross-origin and non-GET network guards to every spec. Run under production-like CSP.
- Every M1–M18 is `verified` only with a test path plus actual passing command output. CI Chromium E2E required. Do not call pending human checks done. End state = release candidate pending publish permission and brand clearance.
- Review final working app as a real end user and fix all P0/P1 defects. Do not disable tests to get green status.

DELIVERABLES
- Complete code in repo, working local preview and production build.
- `TASKS.md`, `docs/DECISIONS.md`, `docs/RELEASE_REPORT.md`, screenshot assets, README/license/CI, test fixtures and test results.
- Concise final summary: features implemented, actual commands/results, known limitations, commit hashes if any, exact steps to deploy static `dist` to Cloudflare Pages, items requiring my manual confirmation.

NOW READ THE AUDITED v1.1 REPOSITORY AND START PHASE 0. DO NOT STOP WITH A PLAN OR AN ATTRACTIVE EMPTY UI. EXECUTE EVERY TESTABLE MUST, RETRY FAILED GATES, KEEP HONEST RESUME CHECKPOINTS. DO NOT ASK MY APPROVAL FOR ROUTINE WORK; NEVER PUBLISH WITHOUT PERMISSION.
