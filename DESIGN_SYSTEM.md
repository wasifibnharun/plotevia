# PlotLab - UI/UX and Design Specification

## North-star experience
A scientific instrument meets a premium creative workspace: immediate useful graph center stage, controls tucked into an elegant inspector, deliberate typography, rich micro-interactions without distracting from data. No generic dashboard full of meaningless KPI cards. Never use a gigantic hero that prevents first-time visitors from graphing.

## Primary layout: desktop (>= 1100px)
- Top command bar (56–64 px): brand, project name, undo/redo, New/Open/Save, theme toggle, Export action.
- **One left panel** (260–300 px) with consistent tabs: **Data · Series · Fit · Style** (plus Plot on narrow screens). It owns both configuration and analysis results; do not build a second inspector in v1.
- Center plot: largest remaining surface, chart toolbar (Zoom in/Zoom out/Auto range/Export), generated accessible summary.
- Bottom drawer: data table, validation errors and raw-versus-parsed reading. Can collapse; scrolling stays inside the drawer.
- Autosave/recovery state is discoverable without distracting banners when healthy.

## Tablet (700-1099px)
- Chart remains prominent; controls move into a docked/collapsible sheet. Tabs **Plot · Data · Series · Fit · Style** with same terms as desktop.
- Import/export persistent in compact top command bar; no 300px+320px dual inspector squeezes.

## Mobile (<= 699px)
- Single full-width chart card. Tabs **Plot · Data · Series · Fit · Style**; editor opens a focused sheet, with bounded internal horizontal table scrolling.
- 44px minimum touch targets; export uses an appropriately sized preview and preset, not mobile viewport width; no page-wide horizontal overflow.

## Visual language
- Background: deep near-black/graphite (#0A0F1C / #111827) in dark mode; soft off-white (#F7F9FC) light.
- Accent, dark UI: #4F8BFF (5.89:1 on #0A0F1C, 5.47:1 on #111827). Labels on filled accent buttons use #0A0F1C (5.89:1); white on #4F8BFF is 3.25:1 and is not allowed for text.
- Accent, light UI: #2563EB (4.90:1 on #F7F9FC; white label 5.17:1). In light UI, #4F8BFF (3.08:1) is limited to non-text graphics, and cyan #38BDF8 (2.03:1) is decorative only.
- Success/warning colours are always paired with an icon and text.
- docs/DESIGN_TOKENS.md lists every text/background token pair; a unit test asserts WCAG ratios ≥ 4.5:1 for normal text and ≥ 3:1 for large text and UI components.
- Each chart preset has an 8-colour series palette with ≥ 3:1 contrast against that preset's plot background, combined with distinct default marker shapes per series index and dashed fit lines, so series are distinguishable without colour.
- Keep graph series visually distinguishable and accessible; palette supports many series beyond only hue.
- Fonts: self-hosted open-license sans (or system UI) and a tabular-numeral/monospace option for equations. No third-party font requests.
- Surfaces: restrained 8-14px corner radius, subtle borders, minimal shadows, purposeful whitespace.
- Icons: consistent open-source line icons, labeled where clarity matters.
- Animations: ~120-220ms transitions, respect prefers-reduced-motion; never animate data changes in a way that misrepresents a plot.

## Critical screens/states
1. Fresh workspace: a visually attractive example chart already loaded, plus "Paste data", "Import CSV/XLSX", "Start blank".
2. Data import wizard: source > preview > select sheet (if XLSX) > choose header/columns > validation summary > add series.
3. Primary chart view: scientific chart, sensible axes and units, hover readout, fit overlay.
4. Analysis panel: fit method, equation, R-squared, point count, rejected points, limits and cautions.
5. Customize: chart title, axis names+units, scale, legend/grid, series styling, presets.
6. Export dialog: format, resolution (raster), transparent vs opaque background, preview, button.
7. Project file load failure: actionable, preserves existing work rather than destroying it.
8. Error/empty states: malformed CSV, no valid points, all-identical X or too few distinct X for the chosen fit, ill-conditioned quadratic, unsupported XLS, oversized file.

## Interaction rules
- Show meaningful default graph in one click; prevent empty plot dead ends.
- Every icon-only control must have a label via accessible name and tooltip.
- State changes should be immediate with optimistic local feedback; expensive tasks show nonblocking progress.
- Display original imported values and normalized numeric interpretation; expose skipped rows.
- Sort by X is an explicit undoable operation. In line mode, the connection order is current **table row order**. Manual chart ranges never silently exclude points from the underlying regression; S2 adds a notice when plot points are hidden by manual bounds.
- No destructive action (clear/reimport) without warning or undo.
- Accessible shortcuts: Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z and Ctrl+Y redo, Ctrl/Cmd+S save, Escape close dialogs. Ctrl+Z within active text field retains native text undo. Commit field edits on blur/Enter as one history step.
- Provide contextual inline help for R-squared, log axes, uncertainty and coefficient meaning.
- The export preview is the source of truth: the exported file matches the preview at the chosen size and preset, and never crops titles, legends or the equation block.

## Design QA
- Evaluate at 390x844, 768x1024, 1366x768, 1920x1080.
- Test dark/light, empty/importing/error/valid states, long labels, large numbers, up to 5 series, reduced motion, keyboard-only flows.
- Avoid layout shifts when changing chart types or fit results.
- **Chart accessibility contract.**
  - The chart is a `<figure>` with `tabindex=0`, labelled by the chart title and described by a visually hidden, auto-generated summary: series names, points used/excluded, axis labels/units/scales/ranges, fit equations and R².
  - Point-level values are reached by keyboard and screen reader through the data table (with a status/reason column), not inside the plot. Hover tooltips are a pointer convenience and never the only path to a value.
  - Chart toolbar: labelled buttons Zoom in, Zoom out, Auto range, Export.
  - Tab order: top bar → panel tabs (ARIA tabs, arrow keys) → panel controls → chart toolbar → chart figure → table. The table follows the ARIA grid pattern: arrows move, Enter/F2 edit, Enter commit, Escape cancel.
  - Status is never colour-only: icon plus text (e.g. "Excluded: non-numeric").
  - Automated: axe reports zero serious/critical violations for fresh workspace, each import step, export dialog, error state, both UI themes, at 390 and 1366 px. A Playwright keyboard-only spec runs sample → linear fit → SVG export without pointer events.

## Distinctive demo moments
1. Paste two columns from a spreadsheet and instantly see a beautiful calibrated chart.
2. Switch on fit -> equation and R-squared appear with a smooth visible trendline.
3. Flip between lab-paper and dark presentation themes without losing data.
4. Export crisp SVG and place it inside a lab report; show zoomed vector fidelity.
