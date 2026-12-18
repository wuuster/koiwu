import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('.'),
  // The built package, not the source: this is what an app installs, worker file included.
  resolve: { alias: { '@koiwu/react-hooklink-data': here('../../dist/index.js') } },
  build: { target: 'es2022' },
  preview: { port: 4185, strictPort: true },
});
