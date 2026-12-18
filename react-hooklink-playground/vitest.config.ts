import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: { provider: 'v8', include: ['src/theme.ts', 'src/sources.ts'], reporter: ['text'], thresholds: { statements: 95, branches: 90, functions: 95, lines: 95 } },
  },
});
