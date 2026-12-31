import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { basisTranscoder } from './tools/basisTranscoder.ts';
import { buildStamp, commitSha } from './tools/buildStamp.ts';
import { modelVersions, publicModels } from './tools/modelVersions.ts';

const VIEWER_CHUNK_BUDGET_KB = 1400;
const PUBLIC_DIR = fileURLToPath(new URL('public', import.meta.url));
const gitHead = () => execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });

export default defineConfig({
  base: '/snowboard/',
  plugins: [react(), basisTranscoder()],
  define: {
    __BUILD__: JSON.stringify(buildStamp(commitSha(process.env, gitHead), new Date())),
    __MODEL_VERSIONS__: JSON.stringify(modelVersions(publicModels(PUBLIC_DIR))),
  },
  build: {
    outDir: fileURLToPath(new URL('../../dist/snowboard', import.meta.url)),
    emptyOutDir: true,
    chunkSizeWarningLimit: VIEWER_CHUNK_BUDGET_KB,
  },
});
