import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Two pages, not one: index.html is the game's canvas, survey.html is the
// event form. Naming index.html explicitly is required — the moment
// rollupOptions.input is set, Vite stops inferring it.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        survey: fileURLToPath(new URL('./survey.html', import.meta.url)),
      },
    },
  },
});
