import { useEffect, useRef, useState } from 'react';

export function App() {
  const plotRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const mod = await import('plotly.js-basic-dist-min');
        const Plotly = mod.default ?? (mod as unknown as typeof import('plotly.js-basic-dist-min').default);
        if (!active || !plotRef.current) return;
        await Plotly.react(
          plotRef.current,
          [{ type: 'scatter', mode: 'markers', name: 'Cal', x: [0, 1, 2], y: [1, 3, 5] }],
          { title: { text: 'CSP Smoke' } },
          { displayModeBar: false, displaylogo: false },
        );
        if (active) setStatus('ready');
      } catch (err) {
        console.error(err);
        if (active) setStatus('error');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="p-6">
      <h1>PlotLab Boot</h1>
      <p data-testid="csp-smoke-status">{status}</p>
      <div ref={plotRef} data-testid="csp-smoke-plot" style={{ width: 600, height: 400 }} />
    </main>
  );
}
