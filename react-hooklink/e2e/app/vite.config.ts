import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('.'),
  // The built package, not the source.
  resolve: { alias: { '@koiwu/react-hooklink': here('../../dist/index.js') } },
  // A sandboxed frame has the origin "null" and still has to load the scripts.
  preview: { port: 4179, strictPort: true, cors: true },
});
