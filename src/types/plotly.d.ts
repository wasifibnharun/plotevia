declare module 'plotly.js-basic-dist-min' {
  export interface PlotlyErrorBar {
    type: 'data';
    array: Array<number | null>;
    arrayminus?: Array<number | null>;
    symmetric: boolean;
    visible: boolean;
    color?: string;
    thickness?: number;
    width?: number;
  }

  export interface PlotlyTrace {
    type: 'scatter';
    mode: 'markers' | 'lines' | 'lines+markers';
    name: string;
    x: number[];
    y: number[];
    customdata?: Array<[string, string, number]>;
    hovertemplate?: string;
    hoverinfo?: 'skip' | 'none' | 'all' | 'text';
    marker?: {
      color?: string;
      symbol?: string;
      size?: number;
    };
    line?: {
      color?: string;
      width?: number;
      dash?: 'solid' | 'dash' | 'dot';
    };
    error_y?: PlotlyErrorBar;
    showlegend?: boolean;
  }

  export interface PlotlyAnnotation {
    xref: 'paper';
    yref: 'paper';
    x: number;
    y: number;
    xanchor: 'left' | 'right' | 'center';
    yanchor: 'top' | 'bottom' | 'middle';
    align: 'left' | 'right' | 'center';
    text: string;
    showarrow: boolean;
    bgcolor?: string;
    bordercolor?: string;
    borderwidth?: number;
    borderpad?: number;
    font?: {
      family?: string;
      size?: number;
      color?: string;
    };
  }

  export interface PlotlyAxisLayout {
    title?: {
      text: string;
      font?: { family?: string; size?: number; color?: string };
      standoff?: number;
    };
    type?: 'linear' | 'log';
    range?: [number, number];
    autorange?: boolean;
    showgrid?: boolean;
    gridcolor?: string;
    zerolinecolor?: string;
    linecolor?: string;
    tickfont?: { family?: string; size?: number; color?: string };
    automargin?: boolean;
  }

  export interface PlotlyLayout {
    title?: {
      text: string;
      font?: { family?: string; size?: number; color?: string };
      x?: number;
      xanchor?: 'center' | 'left';
    };
    paper_bgcolor?: string;
    plot_bgcolor?: string;
    font?: { family?: string; size?: number; color?: string };
    xaxis?: PlotlyAxisLayout;
    yaxis?: PlotlyAxisLayout;
    showlegend?: boolean;
    legend?: {
      orientation?: 'h' | 'v';
      x?: number;
      y?: number;
      xanchor?: 'left' | 'center' | 'right';
      yanchor?: 'top' | 'bottom' | 'middle';
      bgcolor?: string;
      bordercolor?: string;
      borderwidth?: number;
      font?: { family?: string; size?: number; color?: string };
    };
    annotations?: PlotlyAnnotation[];
    margin?: { l?: number; r?: number; t?: number; b?: number; pad?: number };
    autosize?: boolean;
    width?: number;
    height?: number;
    hovermode?: 'closest' | false;
  }

  export interface PlotlyConfig {
    displayModeBar?: boolean;
    displaylogo?: boolean;
    showLink?: boolean;
    showSendToCloud?: boolean;
    showEditInChartStudio?: boolean;
    responsive?: boolean;
    staticPlot?: boolean;
  }

  export interface PlotlyHTMLElement extends HTMLElement {
    on?: (event: string, cb: (data: Record<string, unknown>) => void) => void;
    removeAllListeners?: (event: string) => void;
    _fullLayout?: {
      xaxis?: { range?: [number, number]; type?: 'linear' | 'log' };
      yaxis?: { range?: [number, number]; type?: 'linear' | 'log' };
    };
  }

  export interface ToImageOptions {
    format: 'png' | 'svg' | 'jpeg' | 'webp';
    width: number;
    height: number;
    scale?: number;
  }

  export interface PlotlyModule {
    react: (
      root: HTMLElement,
      data: PlotlyTrace[],
      layout: PlotlyLayout,
      config?: PlotlyConfig,
    ) => Promise<PlotlyHTMLElement>;
    purge: (root: HTMLElement) => void;
    relayout: (root: HTMLElement, update: Record<string, unknown>) => Promise<PlotlyHTMLElement>;
    toImage: (
      rootOrFig:
        | HTMLElement
        | { data: PlotlyTrace[]; layout: PlotlyLayout; config?: PlotlyConfig },
      opts: ToImageOptions,
    ) => Promise<string>;
  }

  const Plotly: PlotlyModule;
  export default Plotly;
}
