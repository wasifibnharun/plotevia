import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { generateDistNotices } from './scripts/generate-notices.mjs';

const securityHeaders = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'plotevia-notices',
      async closeBundle() {
        await generateDistNotices(process.cwd(), resolve(process.cwd(), 'dist'));
      },
    },
  ],
  worker: {
    format: 'es',
  },
  preview: {
    port: 4173,
    strictPort: true,
    headers: securityHeaders,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('plotly.js-basic-dist-min') || id.includes('plotly.js-strict-dist-min')) {
            return 'plotly';
          }
          if (id.includes('read-excel-file') || id.includes('fflate') || id.includes('unzipper-esm') || id.includes('saxen')) {
            return 'xlsx';
          }
          return undefined;
        },
      },
    },
  },
});
