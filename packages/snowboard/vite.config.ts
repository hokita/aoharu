import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const VIEWER_CHUNK_BUDGET_KB = 1400;

export default defineConfig({
  base: '/snowboard/',
  plugins: [react()],
  build: {
    outDir: fileURLToPath(new URL('../../dist/snowboard', import.meta.url)),
    emptyOutDir: true,
    chunkSizeWarningLimit: VIEWER_CHUNK_BUDGET_KB,
  },
});
