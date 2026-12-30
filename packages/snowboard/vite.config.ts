import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { modelVersions, publicModels } from './tools/modelVersions.ts';

const VIEWER_CHUNK_BUDGET_KB = 1400;
const PUBLIC_DIR = fileURLToPath(new URL('public', import.meta.url));

export default defineConfig({
  base: '/snowboard/',
  plugins: [react()],
  define: {
    __MODEL_VERSIONS__: JSON.stringify(modelVersions(publicModels(PUBLIC_DIR))),
  },
  build: {
    outDir: fileURLToPath(new URL('../../dist/snowboard', import.meta.url)),
    emptyOutDir: true,
    chunkSizeWarningLimit: VIEWER_CHUNK_BUDGET_KB,
  },
});
