# Canonical bundled examples and import fixtures
These samples ship as user-selectable built-in datasets (registry: `src/domain/examples.ts`; assets: `public/examples/`). They are illustrative synthetic measurements. Preserve full numeric precision and the original source rows.

| id | source | scenario | X | Y | Y-error | default fit | expected |
|---|---|---|---|---|---|---|---|
| `calibration` | `SAMPLE_DATA.csv` | Load-cell calibration | Reference mass (g) | Sensor output (mV) | Output uncertainty (mV), symmetric | Linear | m=2 mV/g; b=1 mV; R²=1 |
| `spring` | `SAMPLE_QUADRATIC.csv` | Nonlinear spring, synthetic exact | Displacement (m) | Force (N) | None | Quadratic | a=1 N/m²; b=2 N/m; c=3 N; R²=1 |
| `iv-noisy` | `SAMPLE_NOISY.csv` | Resistor I–V, synthetic measurement error | Voltage (V) | Current (mA) | Y error (mA), symmetric | Linear | m=2.00228571428571 mA/V; b=0.0126666666666667 mA; R²=0.999025440209081 |

Only the calibration sample loads by default on a fresh browser. Selecting sample from modified workspace triggers recovery-snapshot behavior per ARCHITECTURE.

## Journey B fixture
File: `tests/fixtures/journey-b.csv`, X=`Load (N)` and Y=`Extension (mm)`.
- Used source readings: (0,0.00), (1,0.52), (3,1.49), (5,2.51), (6,3.02), (8,4.01): **6 valid**.
- Excluded source readings: Load=2/Y empty; Load=4/Y `abc` nonnumeric; Load empty/Y=3.55: **3 excluded**.
- Exact numeric zero is valid; the note column is not treated as a plotted numeric channel.
