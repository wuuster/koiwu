import { defineConfig } from 'tsup';

export default defineConfig({
  // One entry per part of the package; each is its own import path.
  entry: { forms: 'src/forms/index.ts', table: 'src/table/index.ts', charts: 'src/charts/index.ts' },
  format: ['esm'],
  dts: true,
  sourcemap: false, // maps held the source again: a third of the download, and most of what a search of node_modules found
  clean: true,
  // These are components: a Next.js server must treat them as client code.
  onSuccess: 'node scripts/use-client.mjs',
});
