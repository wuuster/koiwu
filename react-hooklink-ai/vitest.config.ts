import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The hooks from the source next door, so the tests need no build.
  resolve: {
    alias: [
      { find: '@koiwu/react-hooklink-data/react', replacement: fileURLToPath(new URL('../react-hooklink-data/src/react/index.ts', import.meta.url)) },
      { find: '@koiwu/react-hooklink-data/engine', replacement: fileURLToPath(new URL('../react-hooklink-data/src/engine.ts', import.meta.url)) },
      { find: '@koiwu/react-hooklink-data', replacement: fileURLToPath(new URL('../react-hooklink-data/src/index.ts', import.meta.url)) },
      { find: '@koiwu/react-hooklink', replacement: fileURLToPath(new URL('../react-hooklink/src/index.ts', import.meta.url)) },
    ],
  },
  test: {
    // on a shared CI machine a worker can lose a race that a laptop wins; local runs stay strict
    retry: process.env.CI ? 2 : 0,
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test-support/**', 'src/mcp/cli.ts'],
      reporter: ['text'],
      thresholds: { statements: 90, branches: 80, functions: 90, lines: 90 },
    },
  },
});
