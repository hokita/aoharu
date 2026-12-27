import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const HARNESS_PORT = 5199;

export default defineConfig({
  root: here('.'),
  publicDir: here('../../public'),
  server: { port: HARNESS_PORT, strictPort: true },
  resolve: {
    alias: [{ find: /^\.\.\/firebase$/, replacement: here('./fakeFirebase.ts') }],
  },
});
