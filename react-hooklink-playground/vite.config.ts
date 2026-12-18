import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    // The built packages, as an app that installed them would load them.
    alias: {
      '@koiwu/react-hooklink-ui/forms.css': here('../react-hooklink-ui/dist/forms.css'),
      '@koiwu/react-hooklink-ui/table.css': here('../react-hooklink-ui/dist/table.css'),
      '@koiwu/react-hooklink-ui/charts.css': here('../react-hooklink-ui/dist/charts.css'),
      '@koiwu/react-hooklink-ui/forms': here('../react-hooklink-ui/dist/forms.js'),
      '@koiwu/react-hooklink-ui/table': here('../react-hooklink-ui/dist/table.js'),
      '@koiwu/react-hooklink-ui/charts': here('../react-hooklink-ui/dist/charts.js'),
      '@koiwu/react-hooklink-data/react': here('../react-hooklink-data/dist/react.js'),
      '@koiwu/react-hooklink-data': here('../react-hooklink-data/dist/index.js'),
      '@koiwu/react-hooklink': here('../react-hooklink/dist/index.js'),
    },
  },
  build: { target: 'es2022' },
  preview: { port: 4200, strictPort: true },
});
