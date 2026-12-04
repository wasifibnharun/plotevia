# Plotevia — UI/UX & Design System

## 1. Experience Principles

Plotevia pairs an immediate plotting canvas with a focused inspector and accessible data grid. First-time visitors immediately see a plotted calibration dataset with zero onboarding gates or hero banners blocking work.

- **Desktop (`≥ 1024 px`):** Single 56–64 px command bar (`Plotevia`, project name input, autosave status, Undo/Redo, Import, New, Open, Save, dark/light toggle, Export), left inspector (`Data · Series · Fit · Style`), main SVG chart stage with dedicated toolbar (`Zoom in`, `Zoom out`, `Auto range`, `Export`), and collapsible bottom data drawer.
- **Tablet & Mobile (`< 1024 px`, tested at `768×1024` and `390×844`):** Single-column layout with `Plot · Data · Series · Fit · Style` tab switcher, `≥ 44×44 px` interactive touch targets across header and chart toolbar buttons, horizontal scrolling scoped inside the data grid (zero page-wide horizontal overflow), and explicit-dimension export previews independent of viewport width.

---

## 2. Color Tokens & Contrast

All foreground/background token pairs and all 8-color chart preset palettes (`Lab Paper`, `Modern Dark`, `Presentation`) meet WCAG 2.2 AA contrast thresholds (`≥ 4.5:1` for normal text, `≥ 3.0:1` for large text, UI controls, and plotted series against chart backgrounds), automatically verified by [`src/test/designTokens.test.ts`](../src/test/designTokens.test.ts). See [`DESIGN_TOKENS.md`](./DESIGN_TOKENS.md) for exact hex values and contrast ratios.

- **Series differentiation:** Series combine distinct colors, distinct default marker shapes (`circle`, `square`, `diamond`, `triangle-up`, `cross`, `x`), and dashed fit lines so information is never conveyed by color alone.
- **Diagnostic status cues:** Valid/excluded status cells, autosave banners, and regression warnings always pair icons with explicit descriptive text.
- **Typography:** System/local UI sans fonts plus tabular monospace numerals in tables, equations, and statistics; zero remote webfont requests.

---

## 3. Accessibility & Interaction Contract

- **Keyboard workflow:** Full task flow from sample/import selection → linear/quadratic fit → copy/export operates via keyboard alone without pointer events.
  - **ARIA Tabs:** Panel tablists support arrow-key switching (`Left`/`Right`) and roving `tabIndex`.
  - **ARIA Grid:** Data table supports arrow-key navigation across cells, `Enter`/`F2` edit mode, `Enter` commit, and `Escape` cancel.
  - **Modal Dialogs:** [`useDialogFocus.ts`](../src/hooks/useDialogFocus.ts) moves focus into opened dialogs (`ImportWizard`, `ExportDialog`, `InfoModal`, `RecoveryModals`), traps `Tab`/`Shift+Tab` inside the modal, dismisses on `Escape`, and restores focus to the triggering element on close.
  - **Shortcuts:** `Ctrl/Cmd+S` save project, `Ctrl/Cmd+Z` undo, `Ctrl/Cmd+Shift+Z` / `Ctrl/Cmd+Y` redo (preserving native browser undo inside active text fields; consecutive edits to the same title/name/label/unit input coalesce into a single undo step until blur or another action).
- **Screen-reader chart representation:**
  - Chart `<figure tabIndex={0}>` is labeled by the chart title and linked via `aria-describedby` to a live accessible summary listing axis labels, units, scales, active point/exclusion counts, fitted equations, and R².
  - Point-by-point numeric inspection uses the structured data table and CSV export rather than requiring keyboard focus on SVG markers.
- **Independent chart preset vs UI theme:** UI dark/light mode affects the application chrome only; the chart canvas and exports always follow the project's chosen preset (`Lab Paper`, `Modern Dark`, or `Presentation`).

---

## 4. Export & Error State Guarantees

- **Preview-matched exports:** Report (`900×600`), Slide (`1280×720`), Square (`800×800`), and Custom (`300–4000 px`) sizes render inside `ExportDialog` at their selected dimensions and preset. Long unspaced titles wrap programmatically without horizontal clipping down to `300×300`.
- **Actionable errors:** Malformed CSV quotes, unsupported `.xls` files, oversized files/renders (>24 MP PNG or >8,192 px/side), zero-variance X, ill-conditioned quadratics, blocked IndexedDB, and corrupt autosaves surface clear explanations and recovery actions without destroying active user data.

---

*Related docs:* [`DESIGN_TOKENS.md`](./DESIGN_TOKENS.md) · [`ARCHITECTURE.md`](./ARCHITECTURE.md) · [`SCIENTIFIC_METHODOLOGY.md`](./SCIENTIFIC_METHODOLOGY.md) · [`TESTING.md`](./TESTING.md)
