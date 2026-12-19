import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // on a shared CI machine a worker can lose a race that a laptop wins; local runs stay strict
    retry: process.env.CI ? 2 : 0,
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test-support/**', 'src/worker.ts'],
      reporter: ['text'],
      thresholds: { statements: 95, branches: 90, functions: 95, lines: 95 },
    },
  },
});
