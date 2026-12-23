// Runs after tsup: puts the stylesheet next to the JavaScript, with a type declaration so that
// `import '@koiwu/react-hooklink-ai/styles.css'` type checks where TypeScript checks side-effect imports.
import { chmodSync, copyFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
copyFileSync(`${root}src/styles.css`, `${root}dist/styles.css`);
writeFileSync(`${root}dist/styles.css.d.ts`, 'export {};\n');
for (const file of ['mcp.js', 'cli.js']) chmodSync(`${root}dist/${file}`, 0o755);
