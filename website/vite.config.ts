import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import site from './site.json' with { type: 'json' };

// The published site is served from the path of its address (/hooklink-demo/ on GitHub Pages),
// so every page can be opened and shared on its own. The single-file build passes --base ./ instead.
export default defineConfig(({ command, isSsrBuild, isPreview }) => ({
  base: command === 'build' || isPreview ? new URL(site.url).pathname : '/',
  cacheDir: '.vite',
  plugins: [react()],
  // The server build only draws pages, so the public files are not copied a second time.
  build: { copyPublicDir: !isSsrBuild },
}));
