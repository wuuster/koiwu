import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('.'),
  resolve: {
    // The built packages, not the source: this is what an app installs.
    alias: {
      '@koiwu/react-hooklink-ai/styles.css': here('../../dist/styles.css'),
      '@koiwu/react-hooklink-ai': here('../../dist/index.js'),
      '@koiwu/react-hooklink': here('../../../react-hooklink/dist/index.js'),
    },
  },
  build: { target: 'es2022' },
  preview: { port: 4220, strictPort: true },
});
