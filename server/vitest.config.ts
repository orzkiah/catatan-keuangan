import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./test/setup.ts'],
    // Uji memakai satu database bersama, jadi file uji dijalankan berurutan.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
