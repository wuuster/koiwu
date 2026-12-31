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
    external: ['react', 'react/jsx-runtime', '@koiwu/react-hooklink', '@koiwu/react-hooklink-data', '@koiwu/react-hooklink-data/react'],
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
// What most forms import: text, a password, a choice, a checkbox, the summary and the button.
const typicalNames = ['TextField', 'PasswordField', 'Select', 'Checkbox', 'ErrorSummary', 'SubmitButton'];
const typical = await only(typicalNames);
const rows = await Promise.all(names.map(async (name) => ({ name, ...(await only([name])) })));
rows.sort((a, b) => b.gzipped - a.gzipped);
const css = gzipSync(readFileSync(`${root}/dist/forms.css`)).length;

// The data table: its own code, with the pagination and progress bar it uses, and the data package left out.
const tableOnly = (list) => bundle(`export { ${list.join(', ')} } from '@koiwu/react-hooklink-ui/table';`);
const dataTable = await tableOnly(['DataTable']);
const dataFilters = await tableOnly(['DataFilters']);
const tableCss = gzipSync(readFileSync(`${root}/dist/table.css`)).length;

// The charts, each alone (the shared frame, scales and view-as-table are counted in every one).
const chartOnly = (name) => bundle(`export { ${name} } from '@koiwu/react-hooklink-ui/charts';`);
const chartNames = ['BarChart', 'LineChart', 'Histogram', 'ScatterChart', 'DonutChart', 'CandlestickChart', 'Sparkline', 'StatCard'];
const charts = await Promise.all(chartNames.map(async (name) => ({ name, ...(await chartOnly(name)) })));
const allCharts = await bundle(`export { ${chartNames.join(', ')}, AreaChart } from '@koiwu/react-hooklink-ui/charts';`);
const chartsCss = gzipSync(readFileSync(`${root}/dist/charts.css`)).length;

const table = [
  '| Import | Minified (bytes) | Gzipped (bytes) |',
  '|---|---:|---:|',
  ...rows.map((row) => `| ${row.name} | ${row.minified} | ${row.gzipped} |`),
  `| **a typical form** (${typicalNames.join(', ')}) | ${typical.minified} | ${typical.gzipped} |`,
  `| **every component** | ${everything.minified} | ${everything.gzipped} |`,
  `| **forms.css** | ${readFileSync(`${root}/dist/forms.css`).length} | ${css} |`,
  `| **DataTable** (editing, selection, scrolling, filters, columns; Pagination and ProgressBar included) | ${dataTable.minified} | ${dataTable.gzipped} |`,
  `| **DataFilters** alone | ${dataFilters.minified} | ${dataFilters.gzipped} |`,
  `| **table.css** | ${readFileSync(`${root}/dist/table.css`).length} | ${tableCss} |`,
  ...charts.map((c) => `| **${c.name}** (with the shared frame and table view) | ${c.minified} | ${c.gzipped} |`),
  `| **every chart together** | ${allCharts.minified} | ${allCharts.gzipped} |`,
  `| **charts.css** | ${readFileSync(`${root}/dist/charts.css`).length} | ${chartsCss} |`,
].join('\n');
console.log(table);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Size of each import\n\n${table}\n`);
console.log(`\nAn unused import adds ${nothing.minified} bytes.`);

// Budgets. The plan guessed 2 to 4 KB gzipped for the form components, before most of them were
// written. Built, all 24 together are about 9 KB, and a typical form (the six above) stays inside the
// plan's 4 KB, so that is the figure held to it. Every number below is the measured size plus a little
// room (the plan proposed about 15 KB gzipped for DataTable without editing; with editing it is under 10 KB), and a component over the per-component limit needs its reason written here. The stylesheet
// is counted apart. `chart` was 6,400 and is 6,450 since the fourth review, which added to the shared axis code the guards that keep ticks finite and
// ending for numbers at 2^53, past the largest number and too far from zero for a step to change them (about 30 bytes in every chart).
// Exact sums in text, signed stacked bars and the settings of the data table then took `chart` to 6,550 and all together to
// 13,150; reading a pasted amount took every component to 9,750.
// Naming the file button after its field took every component to 9,757 bytes; naming chart buttons after their charts, keeping the
// largest groups and breaking ties by name took every chart to 13,169. Keeping the engine's order of groups, and ordering
// numbers as numbers for a source that cannot, took it to 13,234. Leaving a bar out for a group with no value, and cutting a
// tooltip line that is longer than the chart, took `chart` to 6,600 and all together to 13,350.
const budget = { typical: 4096, everything: 9775, css: 5200, component: 1536, dataTable: 10240, dataFilters: 2048, tableCss: 3072, chart: 6600, allCharts: 13350, chartsCss: 3072 };
const exceptions = {
  FileDrop: { max: 2600, why: 'Drag and drop, the type, size and count checks, the file list, the message and the focus after removing a file.' },
  Combobox: { max: 2300, why: 'The ARIA combobox pattern: filtering, the active option, keys, announcements, and what happens when the field is left.' },
  CurrencyField: { max: 2350, why: 'Everything NumberField does for text, plus the currency symbol and its side, found with Intl, and reading a pasted amount with its symbol and separators.' },
  NumberField: { max: 1850, why: 'Parsing decimals as text rather than as floating point, stepping, clamping and the spinbutton attributes.' },
};

const problems = [];
if (nothing.minified > 0) problems.push(`An unused import adds ${nothing.minified} bytes: something runs when imported.`);
if (typical.gzipped > budget.typical) problems.push(`A typical form is ${typical.gzipped} bytes gzipped (budget ${budget.typical}).`);
if (everything.gzipped > budget.everything) problems.push(`Every component together is ${everything.gzipped} bytes gzipped (budget ${budget.everything}).`);
if (css > budget.css) problems.push(`forms.css is ${css} bytes gzipped (budget ${budget.css}).`);
for (const row of rows) {
  const max = exceptions[row.name]?.max ?? budget.component;
  if (row.gzipped > max) problems.push(`${row.name} is ${row.gzipped} bytes gzipped (limit ${max}).`);
}
if (dataTable.gzipped > budget.dataTable) problems.push(`DataTable is ${dataTable.gzipped} bytes gzipped (budget ${budget.dataTable}).`);
if (dataFilters.gzipped > budget.dataFilters) problems.push(`DataFilters is ${dataFilters.gzipped} bytes gzipped (budget ${budget.dataFilters}).`);
for (const c of charts) if (c.gzipped > budget.chart) problems.push(`${c.name} is ${c.gzipped} bytes gzipped (budget ${budget.chart}).`);
if (allCharts.gzipped > budget.allCharts) problems.push(`Every chart together is ${allCharts.gzipped} bytes gzipped (budget ${budget.allCharts}).`);
if (chartsCss > budget.chartsCss) problems.push(`charts.css is ${chartsCss} bytes gzipped (budget ${budget.chartsCss}).`);
if (tableCss > budget.tableCss) problems.push(`table.css is ${tableCss} bytes gzipped (budget ${budget.tableCss}).`);
// What the published file must and must not contain.
const built = readFileSync(`${root}/dist/forms.js`, 'utf8');
if (!built.startsWith('"use client";')) problems.push('dist/forms.js does not start with "use client", so a server component cannot import it.');
if (/react-hooklink-data/.test(built)) problems.push('dist/forms.js imports the data package: forms must work without it.');
if (/\bstyle\s*[:=]\s*\{/.test(built)) problems.push('dist/forms.js sets an inline style: components are styled by the stylesheet and attributes only.');
const builtTable = readFileSync(`${root}/dist/table.js`, 'utf8');
if (!builtTable.startsWith('"use client";')) problems.push('dist/table.js does not start with "use client".');
if (/from\s*["']@koiwu\/react-hooklink-data["']/.test(builtTable)) problems.push('dist/table.js imports the data package main entry at run time: only its React entry is needed.');
if (/\.style\.cssText|setAttribute\(["']style/.test(builtTable)) problems.push('dist/table.js writes a style attribute: sizes go through the CSS object model.');
if (problems.length > 0) {
  console.error(`\n${problems.join('\n')}`);
  process.exitCode = 1;
}
