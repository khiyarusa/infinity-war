import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 60_000,
    hookTimeout: 180_000,
    coverage: {
      reporter: ['text', 'html'],
      exclude: ['dist/**', 'src/scripts/**', 'src/index.ts'],
    },
  },
});
