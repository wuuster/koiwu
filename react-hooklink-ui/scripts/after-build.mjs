// Runs after tsup: puts the stylesheet next to the JavaScript, with a type declaration so that
// `import '@koiwu/react-hooklink-ui/forms.css'` type checks where TypeScript checks side-effect imports.
import { copyFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
copyFileSync(`${root}src/forms/forms.css`, `${root}dist/forms.css`);
writeFileSync(`${root}dist/forms.css.d.ts`, 'export {};\n');
copyFileSync(`${root}src/table/table.css`, `${root}dist/table.css`);
writeFileSync(`${root}dist/table.css.d.ts`, 'export {};\n');
copyFileSync(`${root}src/charts/charts.css`, `${root}dist/charts.css`);
writeFileSync(`${root}dist/charts.css.d.ts`, 'export {};\n');
