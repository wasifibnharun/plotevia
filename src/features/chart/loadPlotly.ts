import type { PlotlyModule } from 'plotly.js-basic-dist-min';

let plotlyLoader: Promise<PlotlyModule> | null = null;

export function loadPlotly(): Promise<PlotlyModule> {
  if (!plotlyLoader) {
    plotlyLoader = import('plotly.js-basic-dist-min').then((mod) => {
      const resolved =
        (mod as unknown as { default?: PlotlyModule }).default ?? (mod as unknown as PlotlyModule);
      return resolved;
    });
  }
  return plotlyLoader;
}
