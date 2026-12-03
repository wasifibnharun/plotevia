> REVIEW COMPLETE. Retained for provenance. Do not re-run unless requirements materially change. Read AUDIT_RESOLUTION.md for the accepted changes.

# One-shot Claude Opus 5.5 review prompt

You are a principal scientific-software engineer, numerical analyst, UX researcher, and rigorous technical editor. I am building **PlotLab**, a free, open-source browser-based scientific graphing tool intended for a public GitHub and social-media launch.

Read ALL attached documents in full: `00_START_HERE.md`, `PRD.md`, `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `QA_RELEASE_CHECKLIST.md`, and `AGENTS.md`.

Your job is NOT to build the code and NOT to give generic praise. Perform a **single pre-implementation adversarial audit**. The specification should be executable by a Google Antigravity coding agent without a long sequence of owner clarifications.

Check for:
1. Conflicting, vague, unrealistic or unsatisfiable requirements in the free, no-login, static-hosted, browser-only architecture.
2. Missing workflows and acceptance criteria for engineers importing measurements, fitting regressions and exporting report-grade charts.
3. Numerical correctness: degenerate/ill-conditioned regression, coefficient and R-squared definitions, uncertainties vs fit weighting, row exclusions, units and rounding.
4. Plot library bundle/export/browser limitations; dependency licensing, current availability and security; avoid unverified claims.
5. Design realism: responsive data tables, dark/light legibility, keyboard accessibility, meaningful chart interaction and export UX.
6. Recovery and privacy: IndexedDB quota, corrupt projects, file size, malicious data, local-only claims, formula injection in CSV.
7. Scope creep: anything that should be cut or deferred to guarantee polished launch.
8. Whether the agent's sequential autonomy instructions produce working, tested, shippable code instead of stopping at scaffolding or declaring incomplete features finished.

Output exactly:
A. Executive verdict: READY / READY WITH CHANGES / NOT READY.
B. A **numbered issue list**, sorted Blocker > High > Medium, each with source file and heading, why it matters, and a minimal correction.
C. A compact **scope freeze**: MUST for launch, SHOULD, DEFER.
D. **Exact replacement passages** for every Blocker and High issue, with target file/heading and replacement Markdown. Avoid rewriting unrelated passages. If no changes, say so.
E. An updated **agent handoff quality checklist** of at most 15 measurable statements.

Rules: Do not invent unavailable services. Don't add paid APIs, server/database/auth, user accounts, external SaaS, or features that require storing user data in the cloud. No empty buzzwords. Do not recommend further brainstorming or ask me questions unless a genuine release-blocking contradiction exists. Distinguish independently verified facts from assumptions. Keep edits minimal and actionable. **Do not write application code**.
