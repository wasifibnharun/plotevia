# Plotevia — Scientific Methodology, Parsing Rules & Limitations

## 1. Strict Numeric Cell Grammar (`src/domain/parsing.ts`)

Plotevia keeps raw cell text/values separate from parsed finite `number` values so invalid entries are never silently coerced to zero or dropped without explanation:

- **Normalization:** Trims standard and non-breaking (`U+00A0`) whitespace and maps Unicode minus (`U+2212`) to ASCII `-`.
- **Decimal-point mode (default):** Accepts only full matches against `^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$` before conversion with `Number()`.
- **Decimal-comma mode (non-comma delimited CSV/paste):** Replaces a single comma decimal mark cleanly while rejecting ambiguous thousands separators.
- **No `parseFloat`:** ESLint enforces `no-restricted-syntax` to forbid `parseFloat`/`Number.parseFloat` across the codebase.
- **Preserved valid values:** Numeric `0`, `-0` (displayed as `0`), negative scientific notation (`-2e-3`), and valid replicate `X` values are retained.

### Row-Level Exclusion Codes

| Code | Meaning |
|---|---|
| `empty` | Blank / null / whitespace-only cell |
| `non-numeric` | Text that does not match numeric grammar |
| `non-finite` | `NaN`, `Infinity`, `-Infinity`, or spreadsheet error tokens (`#DIV/0!`, `#N/A`, etc.) |
| `separator-ambiguous` | Ambiguous grouping/decimal punctuation (e.g. `1,234` in decimal-point mode) |
| `out-of-range` | Finite-looking literal whose magnitude overflows IEEE-754 double (`±Infinity`) |
| `underflow` | Non-zero numeric literal that underflows to `0` or subnormal loss of fit precision |
| `date-unsupported` | XLSX Date instance or Excel date-formatted cell (date axes are unsupported in v1) |
| `boolean` | Logical `TRUE` / `FALSE` cells |

---

## 2. Ordinary Least Squares Regression (`src/domain/numerics.ts`)

All regression computations use full-precision parsed `(X, Y)` pairs (independent of chart viewport zoom or manual bounds). Uncertainty cells never filter points or weight regressions.

- **Centered arithmetic & overflow protection:** Means use corrected two-pass summation (`m0 = Σv/n; m = m0 + Σ(v - m0)/n`). Deviations are scaled dynamically (`correctedMean`, `safeScaleConvert`, `residualL2Norm`) to prevent intermediate overflow near `1e155–1e200`. Unrepresentable results fail explicitly with `numeric-range` rather than returning `NaN`/`Infinity`.
- **Linear OLS (`y = m·x + b`):** Requires `n ≥ 2` and spread `sqrt(Sxx/n) > 1e-12 · max|xᵢ|`. Fits centered `m = Sxy / Sxx`, `b = ȳ - m·x̄`.
- **Quadratic OLS (`y = a·x² + b·x + c`):** Requires `n ≥ 3` distinct `X`. Constructs `t = (x - x̄) / sx` and solves `[1, t, t²]` via **Householder QR decomposition** (never normal equations `XᵀX`). Condition number `cond = ‖R‖₁ · ‖R⁻¹‖₁`:
  - `cond > 1e10`: refused as ill-conditioned.
  - `1e6 < cond ≤ 1e10`: succeeds with conditioning precision warning.
  - `|x̄|/sx > 1e4`: warns on raw coefficient cancellation sensitivity and also displays centered form `y = α(x - x₀)² + β(x - x₀) + γ` (`x₀ = x̄`).
- **R² handling:** `1 - SSE / SST` (clamped from `[-1e-9, 1 + 1e-9]` to `[0, 1]`, or warned if outside). When `max|yᵢ| = 0` or `sqrt(SST/n) ≤ 1e-12 · max|yᵢ|`, `R²` is reported explicitly as `undefined (Y is constant)`.
- **Standard errors (`n > p`):** Unweighted OLS estimates (`s² = SSE / (n - p)`), propagated via `Cov = s² · R⁻¹R⁻ᵀ` and linear expansion Jacobian for quadratics; explicitly labeled *"unweighted OLS; assumes independent, constant-variance residuals"*.
- **Fit curve sampling:** 256 samples across `[min x used, max x used]` (geometric spacing on log X axes, non-positive Y samples omitted and counted on log Y axes), with linear-interpolation clamping at `±1e308`.

---

## 3. Error Bars, Units & Data Exports

- **Visual-only Y error bars:** Symmetric mode requires a finite `≥ 0` error cell; asymmetric mode requires both finite `≥ 0` `plus` AND `minus` cells (otherwise the bar for that point is omitted cleanly without drawing partial caps, while keeping the `(X, Y)` point in the unweighted fit).
- **Symbolic units:** Empty units are omitted; non-empty units propagate symbolically (`yUnit/xUnit`, `yUnit/xUnit²`, `yUnit`) without automatic unit conversion or dimensional simplification.
- **CSV export (`src/domain/csv.ts`):** UTF-8 with BOM, CRLF RFC-4180 long format (`series,source_row,x,y,y_err_plus,y_err_minus,status,reason`). Text cells beginning with `=`, `+`, `-`, `@`, TAB, or CR are prefixed with a leading `'` for spreadsheet formula safety, while numeric fields (including negative values such as `-2`) export cleanly unprefixed.

---

## 4. Bundled Sample Datasets (`public/examples/`)

| Dataset Key | File | Intended Mapping & Fit | Reference Expected Results |
|---|---|---|---|
| `calibration` | [`SAMPLE_DATA.csv`](../public/examples/SAMPLE_DATA.csv) | `Reference mass (g)` vs `Sensor output (mV)`, symmetric `Output uncertainty (mV)`, **Linear** | `m = 2 mV/g`, `b = 1 mV`, `R² = 1` (5 valid, 0 excluded) |
| `spring` | [`SAMPLE_QUADRATIC.csv`](../public/examples/SAMPLE_QUADRATIC.csv) | `Deflection (mm)` vs `Restoring force (N)`, **Quadratic** | `a = 1.2 N/mm²`, `b = 0.5 N/mm`, `c = 0.1 N`, `R² = 1` |
| `iv-noisy` | [`SAMPLE_NOISY.csv`](../public/examples/SAMPLE_NOISY.csv) | `Voltage (V)` vs `Current (mA)`, symmetric `Y error (mA)`, **Linear** | `m = 2.0022857... mA/V`, `b = 0.0126666... mA`, `R² = 0.99902544...`, `SE(m) = 0.031268858...`, `SE(b) = 0.060887354...` |

---

## 5. Honest Scientific Limitations

- **Unweighted OLS only:** Weighted least squares, cubic/higher-degree polynomials, nonlinear optimization, residual plots, and confidence/prediction bands are not included in v1.
- **No unit conversion or date axes:** Axis units are descriptive labels only, and Excel dates are excluded as `date-unsupported`.
- **No hidden downsampling:** All valid points up to 50,000 total plotted points are rendered as full SVG traces; datasets exceeding documented size/point limits are blocked with explicit recovery guidance rather than approximated.
- **Correlation vs causation:** Regression equations and R² summarize best-fit vertical residuals under OLS assumptions and do not imply physical causation.
