// Reports what each component costs an app that imports only it, with React and the core hooks left
// out, and fails when a budget is passed or unused code stops being left out. Run `npm run build` first.
import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const names = Object.keys(await import('@koiwu/react-hooklink-ui/forms')).filter((name) => /^[A-Z]/.test(name));

async function bundle(code) {
  const { outputFiles } = await build({
    stdin: { contents: code, resolveDir: root },
    bundle: true,
    minify: true,
    format: 'esm',
    external: ['react', 'react/jsx-runtime', '@koiwu/react-hooklink'],
    write: false,
    logLevel: 'silent',
  });
  // Imports of what an app already has are dropped, so only this package's own code is counted.
  const output = outputFiles[0].text.replace(/import(\{[^}]*\}from)?"[^"]*";/g, '').trim();
  return { minified: output.length, gzipped: output ? gzipSync(output).length : 0 };
}

const only = (list) => bundle(`export { ${list.join(', ')} } from '@koiwu/react-hooklink-ui/forms';`);
const nothing = await bundle(`import '@koiwu/react-hooklink-ui/forms';`);
const everything = await only(names);
const rows = await Promise.all(names.map(async (name) => ({ name, ...(await only([name])) })));
rows.sort((a, b) => b.gzipped - a.gzipped);
const css = gzipSync(readFileSync(`${root}/dist/forms.css`)).length;

const table = [
  '| Import | Minified (bytes) | Gzipped (bytes) |',
  '|---|---:|---:|',
  ...rows.map((row) => `| ${row.name} | ${row.minified} | ${row.gzipped} |`),
  `| **every component** | ${everything.minified} | ${everything.gzipped} |`,
  `| **forms.css** | ${readFileSync(`${root}/dist/forms.css`).length} | ${css} |`,
].join('\n');
console.log(table);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Size of each import\n\n${table}\n`);
console.log(`\nAn unused import adds ${nothing.minified} bytes.`);

// Budgets. The plan set 2 to 4 KB gzipped for the form components, with the JavaScript and the
// stylesheet counted apart. A component that goes over needs a reason written here.
const budget = { everything: 4096, css: 3072, component: 1536 };
const exceptions = {};

const problems = [];
if (nothing.minified > 0) problems.push(`An unused import adds ${nothing.minified} bytes: something runs when imported.`);
if (everything.gzipped > budget.everything) problems.push(`Every component together is ${everything.gzipped} bytes gzipped (budget ${budget.everything}).`);
if (css > budget.css) problems.push(`forms.css is ${css} bytes gzipped (budget ${budget.css}).`);
for (const row of rows) {
  const max = exceptions[row.name]?.max ?? budget.component;
  if (row.gzipped > max) problems.push(`${row.name} is ${row.gzipped} bytes gzipped (limit ${max}).`);
}
// What the published file must and must not contain.
const built = readFileSync(`${root}/dist/forms.js`, 'utf8');
if (!built.startsWith('"use client";')) problems.push('dist/forms.js does not start with "use client", so a server component cannot import it.');
if (/react-hooklink-data/.test(built)) problems.push('dist/forms.js imports the data package: forms must work without it.');
if (/\bstyle\s*[:=]\s*\{/.test(built)) problems.push('dist/forms.js sets an inline style: components are styled by the stylesheet and attributes only.');
if (problems.length > 0) {
  console.error(`\n${problems.join('\n')}`);
  process.exitCode = 1;
}
