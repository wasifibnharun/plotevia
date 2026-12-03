# Plotevia Design Tokens & Contrast Verification

Every foreground/background UI pair and chart preset series palette is verified by `src/test/designTokens.test.ts` against WCAG 2.2 AA contrast thresholds:
- Normal text: ≥ 4.5:1
- Large text & non-text UI components / chart series vs plot background: ≥ 3.0:1

## Dark UI Tokens
| Token | Foreground | Background | Ratio | Usage |
|---|---|---|---|---|
| `dark-text-primary` | `#F8FAFC` | `#0A0F1C` | 18.61:1 | Primary text on canvas |
| `dark-text-surface` | `#F8FAFC` | `#111827` | 16.92:1 | Primary text on cards/panels |
| `dark-text-muted` | `#94A3B8` | `#111827` | 7.12:1 | Secondary labels, metadata |
| `dark-accent-text` | `#4F8BFF` | `#0A0F1C` | 5.89:1 | Links/icons on canvas |
| `dark-accent-surface` | `#4F8BFF` | `#111827` | 5.47:1 | Links/icons on panels |
| `dark-accent-button` | `#0A0F1C` | `#4F8BFF` | 5.89:1 | Filled primary button label |
| `dark-success-text` | `#4ADE80` | `#111827` | 10.61:1 | Valid status text + icon |
| `dark-warning-text` | `#FBBF24` | `#111827` | 11.11:1 | Warning text + icon |
| `dark-error-text` | `#F87171` | `#111827` | 6.53:1 | Error text + icon |

## Light UI Tokens
| Token | Foreground | Background | Ratio | Usage |
|---|---|---|---|---|
| `light-text-primary` | `#0F172A` | `#F7F9FC` | 17.04:1 | Primary text on canvas |
| `light-text-surface` | `#0F172A` | `#FFFFFF` | 17.85:1 | Primary text on cards/panels |
| `light-text-muted` | `#475569` | `#FFFFFF` | 7.58:1 | Secondary labels, metadata |
| `light-accent-text` | `#2563EB` | `#F7F9FC` | 4.90:1 | Links/icons on canvas |
| `light-accent-button` | `#FFFFFF` | `#2563EB` | 5.17:1 | Filled primary button label |
| `light-success-text` | `#15803D` | `#FFFFFF` | 5.13:1 | Valid status text + icon |
| `light-warning-text` | `#B45309` | `#FFFFFF` | 5.02:1 | Warning text + icon |
| `light-error-text` | `#B91C1C` | `#FFFFFF` | 6.47:1 | Error text + icon |

*Note:* `#4F8BFF` on `#F7F9FC` (3.08:1) and `#38BDF8` on `#F7F9FC` (2.03:1) are never used for text in light mode.

## Chart Preset Series Palettes (all ≥ 3.0:1 against preset plot background)
- **Lab Paper (`#FFFFFF` bg):** `#1D4ED8`, `#B91C1C`, `#047857`, `#7C3AED`, `#B45309`, `#0E7490`, `#BE185D`, `#374151`
- **Modern Dark (`#0F172A` bg):** `#60A5FA`, `#F87171`, `#34D399`, `#C084FC`, `#FBBF24`, `#22D3EE`, `#F472B6`, `#E2E8F0`
- **Presentation (`#FFFFFF` bg):** `#1E40AF`, `#DC2626`, `#059669`, `#6D28D9`, `#D97706`, `#0891B2`, `#DB2777`, `#111827`
