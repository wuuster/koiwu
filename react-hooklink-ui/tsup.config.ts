import { defineConfig } from 'tsup';

export default defineConfig({
  // One entry per part of the package; each is its own import path.
  entry: { forms: 'src/forms/index.ts', table: 'src/table/index.ts', charts: 'src/charts/index.ts' },
  format: ['esm'],
  dts: true,
  sourcemap: true,
  clean: true,
  // These are components: a Next.js server must treat them as client code.
  onSuccess: 'node scripts/use-client.mjs',
});
