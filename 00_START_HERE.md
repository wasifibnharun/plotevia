# PlotLab - Build Pack v1.1

Status: Independent Claude review received and incorporated. Audited v1.1 specification is frozen for agentic implementation; no app has been coded in this pack.
Updated: 2026-12-03.

## Mission
Build a polished, trustworthy, privacy-first scientific graphing web app for engineering students, educators, and researchers. Users can paste or import measurements, generate publication-ready plots, run transparent numerical analyses, and export results without creating an account or paying anything.

## Frozen constraints
- Free for all visitors, no signup, no paid APIs, no backend, no server-side database.
- Host as a pure static SPA on Cloudflare Pages Free, using the free pages.dev subdomain.
- Keep user datasets in the browser. Do not upload, track, or log them.
- React + TypeScript strict + Vite + Tailwind CSS.
- Real numerical correctness and accessibility matter more than decorative features.
- Open-source GitHub repository, reproducible build, well-licensed dependencies.
- Visual quality: polished scientific workstation, dark-first plus light mode; responsive.
- No AI features in the shipped application. AI is used only during development.

## What changed since v1.0
- Integrated Claude's 3 blockers and 10 high findings, clarified all M/S/DEFER scope and prioritised the tested vertical slice.
- Canonical numeric parsing, stable regression, autosave recovery, privacy/CSP, plotting/export, accessibility and file caps.
- Verified noisy dataset regression figures independently; test evidence is still needed from Gemini's eventual implementation.
- Added `AUDIT_RESOLUTION.md` and `EXAMPLES_AND_FIXTURES.md`; review them before building.

## Document order
1. PRD.md - scope, requirements, acceptance criteria, out-of-scope.
2. DESIGN_SYSTEM.md - product UX, screen anatomy, visual tokens, responsive behavior.
3. ARCHITECTURE.md - stack, data model, algorithms, safety, performance.
4. IMPLEMENTATION_PLAN.md - phases, milestones, tasks, phase gates.
5. QA_RELEASE_CHECKLIST.md - numerical test cases and release requirements.
6. AGENTS.md - standing instructions for code-building agents.
7. CLAUDE_REVIEW_PROMPT.md - one-time independent PRD review prompt.
8. GEMINI_MASTER_PROMPT.md - implementation prompt for Google Antigravity.
9. AUDIT_RESOLUTION.md - review response, accepted changes and decisions.
10. EXAMPLES_AND_FIXTURES.md - dataset registry and Journey B expected outcome.
11. SAMPLE_DATA.csv, SAMPLE_NOISY.csv, SAMPLE_QUADRATIC.csv and tests/fixtures/journey-b.csv - immutable sample data.

## Suggested workflow
1. **Claude independent review completed** on 2026-12-03; original audit is included verbatim as `CLAUDE_AUDIT_ORIGINAL.txt`. No second audit required before coding unless the scope changes.
2. Extract this v1.1 folder into a **new project repo**; copy `AGENTS.md` and all the specification files into the repository root. `tests/fixtures/journey-b.csv` contains a known import acceptance case. Initialize Git.
3. Open the repo in Google Antigravity, select Orchestrator (Gemini Neon/Hydrogen) if available; otherwise use Gemini Neon. Paste **`GEMINI_MASTER_PROMPT.md`** in full as the **single build instruction**. It is deliberately designed to avoid prompts between phases.
4. Agent runs `npm ci`, `npm run verify`, named Playwright E2E and audits the build after each phase. No guessed outputs or fake completion.
5. The **release candidate** must clear every M1–M18 and P0/P1 issue. Only you can authorize public GitHub push/Cloudflare deployment and branding clearance.

## Branding caveat
PlotLab is a working name; Mitov Software already sells a plotting component product called PlotLab. Verify branding and trademark implications before creating public assets; if needed rebrand without changing the product specification. Do not claim the name is legally cleared.

## Target release
Ship the **core** product finished and correct, not dozens of half-working modes. The MVP is sufficiently impressive when its sample dataset -> regression -> styling -> high-resolution export journey works flawlessly.
