import { APP_IDENTIFIER, APP_VERSION, SCHEMA_VERSION } from '../config/brand';
import type { MarkerShape, PlotLabProject } from './project';

export type ExampleId = 'calibration' | 'spring' | 'iv-noisy';

export interface ExampleDescriptor {
  id: ExampleId;
  title: string;
  subtitle: string;
  assetPath: string;
  expectedSummary: string;
  buildProject: (nowIso?: string) => PlotLabProject;
}

export const LAB_PAPER_PALETTE = [
  '#1D4ED8',
  '#B91C1C',
  '#047857',
  '#7C3AED',
  '#B45309',
  '#0E7490',
  '#BE185D',
  '#374151',
] as const;

export const MODERN_DARK_PALETTE = [
  '#60A5FA',
  '#F87171',
  '#34D399',
  '#C084FC',
  '#FBBF24',
  '#22D3EE',
  '#F472B6',
  '#E2E8F0',
] as const;

export const PRESENTATION_PALETTE = [
  '#1E40AF',
  '#DC2626',
  '#059669',
  '#6D28D9',
  '#D97706',
  '#0891B2',
  '#DB2777',
  '#111827',
] as const;

export const SERIES_MARKERS: readonly MarkerShape[] = [
  'circle',
  'square',
  'diamond',
  'triangle-up',
  'cross',
  'x',
];

export const EXAMPLE_REGISTRY: Record<ExampleId, ExampleDescriptor> = {
  calibration: {
    id: 'calibration',
    title: 'Load-cell calibration',
    subtitle: 'Exact linear response with symmetric output uncertainty',
    assetPath: '/examples/SAMPLE_DATA.csv',
    expectedSummary: 'Linear: m = 2 mV/g, b = 1 mV, R² = 1',
    buildProject: (nowIso = new Date().toISOString()): PlotLabProject => ({
      schemaVersion: SCHEMA_VERSION,
      app: APP_IDENTIFIER,
      appVersion: APP_VERSION,
      id: 'sample-calibration',
      name: 'Load-cell calibration',
      createdAt: nowIso,
      updatedAt: nowIso,
      settings: { significantDigits: 6 },
      tables: [
        {
          id: 'tbl-calibration',
          name: 'SAMPLE_DATA.csv',
          headers: ['Reference mass (g)', 'Sensor output (mV)', 'Output uncertainty (mV)'],
          rows: [
            ['0', '1', '0.1'],
            ['1', '3', '0.1'],
            ['2', '5', '0.15'],
            ['3', '7', '0.1'],
            ['4', '9', '0.2'],
          ],
          source: {
            kind: 'sample',
            fileName: 'SAMPLE_DATA.csv',
            sheetName: null,
            headerRowIndex: 0,
            decimalSeparator: '.',
            encoding: 'utf-8',
          },
        },
      ],
      series: [
        {
          id: 'ser-calibration',
          name: 'Load-cell response',
          tableId: 'tbl-calibration',
          xColumn: 0,
          yColumn: 1,
          errorBars: { mode: 'symmetric', column: 2 },
          visible: true,
          style: {
            color: LAB_PAPER_PALETTE[0],
            marker: 'circle',
            markerSize: 8,
            showMarkers: true,
            showLine: false,
            lineWidth: 2,
          },
          fit: { kind: 'none', visible: true, showEquationOnChart: true },
        },
      ],
      chart: {
        title: 'Load-cell calibration curve',
        x: { label: 'Reference mass', unit: 'g', scale: 'linear', min: null, max: null },
        y: { label: 'Sensor output', unit: 'mV', scale: 'linear', min: null, max: null },
        theme: 'lab-paper',
        legend: true,
        grid: true,
      },
      export: {
        preset: 'report',
        width: 900,
        height: 600,
        scale: 2,
        transparent: false,
      },
    }),
  },

  spring: {
    id: 'spring',
    title: 'Nonlinear spring response',
    subtitle: 'Exact quadratic force-displacement curve',
    assetPath: '/examples/SAMPLE_QUADRATIC.csv',
    expectedSummary: 'Quadratic: a = 1 N/m², b = 2 N/m, c = 3 N, R² = 1',
    buildProject: (nowIso = new Date().toISOString()): PlotLabProject => ({
      schemaVersion: SCHEMA_VERSION,
      app: APP_IDENTIFIER,
      appVersion: APP_VERSION,
      id: 'sample-spring',
      name: 'Nonlinear spring response',
      createdAt: nowIso,
      updatedAt: nowIso,
      settings: { significantDigits: 6 },
      tables: [
        {
          id: 'tbl-spring',
          name: 'SAMPLE_QUADRATIC.csv',
          headers: ['Displacement (m)', 'Force (N)'],
          rows: [
            ['-2', '3'],
            ['-1', '2'],
            ['0', '3'],
            ['1', '6'],
            ['2', '11'],
          ],
          source: {
            kind: 'sample',
            fileName: 'SAMPLE_QUADRATIC.csv',
            sheetName: null,
            headerRowIndex: 0,
            decimalSeparator: '.',
            encoding: 'utf-8',
          },
        },
      ],
      series: [
        {
          id: 'ser-spring',
          name: 'Spring force',
          tableId: 'tbl-spring',
          xColumn: 0,
          yColumn: 1,
          errorBars: { mode: 'none' },
          visible: true,
          style: {
            color: LAB_PAPER_PALETTE[1],
            marker: 'square',
            markerSize: 8,
            showMarkers: true,
            showLine: false,
            lineWidth: 2,
          },
          fit: { kind: 'quadratic', visible: true, showEquationOnChart: true },
        },
      ],
      chart: {
        title: 'Nonlinear spring force vs displacement',
        x: { label: 'Displacement', unit: 'm', scale: 'linear', min: null, max: null },
        y: { label: 'Force', unit: 'N', scale: 'linear', min: null, max: null },
        theme: 'lab-paper',
        legend: true,
        grid: true,
      },
      export: {
        preset: 'report',
        width: 900,
        height: 600,
        scale: 2,
        transparent: false,
      },
    }),
  },

  'iv-noisy': {
    id: 'iv-noisy',
    title: 'Resistor I–V (noisy)',
    subtitle: 'Experimental current-voltage readings with error bars',
    assetPath: '/examples/SAMPLE_NOISY.csv',
    expectedSummary: 'Linear: m ≈ 2.0023 mA/V, b ≈ 0.0127 mA, R² ≈ 0.99903',
    buildProject: (nowIso = new Date().toISOString()): PlotLabProject => ({
      schemaVersion: SCHEMA_VERSION,
      app: APP_IDENTIFIER,
      appVersion: APP_VERSION,
      id: 'sample-iv-noisy',
      name: 'Resistor I-V curve',
      createdAt: nowIso,
      updatedAt: nowIso,
      settings: { significantDigits: 6 },
      tables: [
        {
          id: 'tbl-iv',
          name: 'SAMPLE_NOISY.csv',
          headers: ['Voltage (V)', 'Current (mA)', 'Y error (mA)'],
          rows: [
            ['0.5', '1.07', '0.08'],
            ['1.0', '2.01', '0.07'],
            ['1.5', '2.93', '0.09'],
            ['2.0', '4.04', '0.1'],
            ['2.5', '4.97', '0.09'],
            ['3.0', '6.08', '0.1'],
          ],
          source: {
            kind: 'sample',
            fileName: 'SAMPLE_NOISY.csv',
            sheetName: null,
            headerRowIndex: 0,
            decimalSeparator: '.',
            encoding: 'utf-8',
          },
        },
      ],
      series: [
        {
          id: 'ser-iv',
          name: 'Measured current',
          tableId: 'tbl-iv',
          xColumn: 0,
          yColumn: 1,
          errorBars: { mode: 'symmetric', column: 2 },
          visible: true,
          style: {
            color: LAB_PAPER_PALETTE[2],
            marker: 'diamond',
            markerSize: 8,
            showMarkers: true,
            showLine: false,
            lineWidth: 2,
          },
          fit: { kind: 'linear', visible: true, showEquationOnChart: true },
        },
      ],
      chart: {
        title: 'Resistor I–V characteristic',
        x: { label: 'Voltage', unit: 'V', scale: 'linear', min: null, max: null },
        y: { label: 'Current', unit: 'mA', scale: 'linear', min: null, max: null },
        theme: 'lab-paper',
        legend: true,
        grid: true,
      },
      export: {
        preset: 'report',
        width: 900,
        height: 600,
        scale: 2,
        transparent: false,
      },
    }),
  },
};

export function createBlankProject(nowIso = new Date().toISOString()): PlotLabProject {
  return {
    schemaVersion: SCHEMA_VERSION,
    app: APP_IDENTIFIER,
    appVersion: APP_VERSION,
    id: `proj-${Date.now()}`,
    name: 'Untitled experiment',
    createdAt: nowIso,
    updatedAt: nowIso,
    settings: { significantDigits: 6 },
    tables: [
      {
        id: 'tbl-1',
        name: 'Table 1',
        headers: ['X', 'Y'],
        rows: Array.from({ length: 10 }, () => [null, null]),
        source: {
          kind: 'blank',
          fileName: null,
          sheetName: null,
          headerRowIndex: 0,
          decimalSeparator: '.',
          encoding: null,
        },
      },
    ],
    series: [
      {
        id: 'ser-1',
        name: 'Series 1',
        tableId: 'tbl-1',
        xColumn: 0,
        yColumn: 1,
        errorBars: { mode: 'none' },
        visible: true,
        style: {
          color: LAB_PAPER_PALETTE[0],
          marker: 'circle',
          markerSize: 8,
          showMarkers: true,
          showLine: false,
          lineWidth: 2,
        },
        fit: { kind: 'none', visible: true, showEquationOnChart: false },
      },
    ],
    chart: {
      title: 'Experimental measurement',
      x: { label: 'X', unit: '', scale: 'linear', min: null, max: null },
      y: { label: 'Y', unit: '', scale: 'linear', min: null, max: null },
      theme: 'lab-paper',
      legend: true,
      grid: true,
    },
    export: {
      preset: 'report',
      width: 900,
      height: 600,
      scale: 2,
      transparent: false,
    },
  };
}

export function createFiveSeriesFixture(nowIso = new Date().toISOString()): PlotLabProject {
  return {
    schemaVersion: SCHEMA_VERSION,
    app: APP_IDENTIFIER,
    appVersion: APP_VERSION,
    id: 'fixture-five-series',
    name: 'Five-series benchmark',
    createdAt: nowIso,
    updatedAt: nowIso,
    settings: { significantDigits: 6 },
    tables: [
      {
        id: 'tbl-multi',
        name: 'Channels 1-5',
        headers: ['X (s)', 'Y1 (V)', 'Y2 (V)', 'Y3 (V)', 'Y4 (V)', 'Y5 (V)'],
        rows: [
          ['0', '1', '2', '3', '4', '5'],
          ['1', '2', '3.5', '5', '6.5', '8'],
          ['2', '3', '5', '7', '9', '11'],
          ['3', '4', '6.5', '9', '11.5', '14'],
        ],
        source: {
          kind: 'csv',
          fileName: 'five-series.csv',
          sheetName: null,
          headerRowIndex: 0,
          decimalSeparator: '.',
          encoding: 'utf-8',
        },
      },
    ],
    series: [0, 1, 2, 3, 4].map((idx) => ({
      id: `ser-${idx + 1}`,
      name: `Channel ${idx + 1}`,
      tableId: 'tbl-multi',
      xColumn: 0,
      yColumn: idx + 1,
      errorBars: { mode: 'none' as const },
      visible: true,
      style: {
        color: LAB_PAPER_PALETTE[idx]!,
        marker: SERIES_MARKERS[idx % SERIES_MARKERS.length]!,
        markerSize: 8,
        showMarkers: true,
        showLine: true,
        lineWidth: 2,
      },
      fit: { kind: idx === 0 ? ('linear' as const) : ('none' as const), visible: true, showEquationOnChart: idx === 0 },
    })),
    chart: {
      title: 'Multi-channel comparison',
      x: { label: 'Time', unit: 's', scale: 'linear', min: null, max: null },
      y: { label: 'Voltage', unit: 'V', scale: 'linear', min: null, max: null },
      theme: 'lab-paper',
      legend: true,
      grid: true,
    },
    export: {
      preset: 'report',
      width: 900,
      height: 600,
      scale: 2,
      transparent: false,
    },
  };
}
