import { defineConfig } from 'tsup';

export default defineConfig({
  // `index` is what an app imports (it starts the worker), `engine` runs the same code in the page for
  // tests and small data, `react` holds the hooks, and `worker` is the file the worker runs.
  entry: { index: 'src/index.ts', engine: 'src/engine.ts', react: 'src/react/index.ts', worker: 'src/worker.ts' },
  format: ['esm'],
  dts: { entry: { index: 'src/index.ts', engine: 'src/engine.ts', react: 'src/react/index.ts' } },
  sourcemap: false, // maps held the source again: a third of the download, and most of what a search of node_modules found
  clean: true,
  splitting: true,
  target: 'es2022',
});
