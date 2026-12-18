import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('.'),
  resolve: {
    // The built packages, not the source: this is what an app installs.
    alias: {
      '@koiwu/react-hooklink-ui/forms.css': here('../../dist/forms.css'),
      '@koiwu/react-hooklink-ui/forms': here('../../dist/forms.js'),
      '@koiwu/react-hooklink-ui/table.css': here('../../dist/table.css'),
      '@koiwu/react-hooklink-ui/charts.css': here('../../dist/charts.css'),
      '@koiwu/react-hooklink-ui/charts': here('../../dist/charts.js'),
      '@koiwu/react-hooklink-ui/table': here('../../dist/table.js'),
      '@koiwu/react-hooklink-data/react': here('../../../react-hooklink-data/dist/react.js'),
      '@koiwu/react-hooklink-data': here('../../../react-hooklink-data/dist/index.js'),
      '@koiwu/react-hooklink': here('../../../react-hooklink/dist/index.js'),
    },
  },
  plugins: [
    {
      // The gallery used by the unit tests imports the components from source. Here it must use the build.
      name: 'gallery-uses-the-build',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source === './index' && importer?.endsWith('/forms/Gallery.tsx')) return here('../../dist/forms.js');
        return null;
      },
    },
  ],
  build: { target: 'es2022' },
  preview: { port: 4180, strictPort: true },
});
