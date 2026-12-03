import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { z } from 'zod';
import './index.css';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { usePlotLabStore } from './app/store';

z.config({ jitless: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary
      areaName="Application shell"
      getProjectSnapshot={() => usePlotLabStore.getState().project}
    >
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
