import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['functions/src/**/*.emulator.ts', 'rules/**/*.emulator.ts'],
    testTimeout: 20_000,
    fileParallelism: false,
  },
});
