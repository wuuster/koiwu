// Reports what each part of the package costs an app that uses it, and fails when a budget is passed, when
// the page's part starts to carry the engine, or when importing runs code. Run `npm run build` first.
//
// Four numbers matter: the worker (the engine, loaded in a worker only when files are opened), the entry the
// page loads to start it, the hooks, and the in-thread engine for tests and small data. React is left out of
// all of them, because the app has it already. Sizes are minified and gzipped, the way a production bundle
// ships them.
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = `${root}dist`;

async function bundle(entry) {
  const { outputFiles } = await build({
    entryPoints: [`${dist}/${entry}`],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    external: ['react'],
    write: false,
    logLevel: 'silent',
  });
  const text = outputFiles[0].text;
  const imports = [...text.matchAll(/(?:from|import)\s*"([^"]+)"/g)].map((match) => match[1]);
  // Imports of what an app already has are dropped, so only this package's own code is counted.
  const code = text.replace(/import(\{[^}]*\}from)?"[^"]*";/g, '').trim();
  return { minified: code.length, gzipped: code ? gzipSync(code).length : 0, imports };
}

// An import that is never used must cost nothing: importing the package runs no code.
async function unused(entry) {
  const { outputFiles } = await build({
    stdin: { contents: `import '${dist}/${entry}';`, resolveDir: root },
    bundle: true,
    minify: true,
    format: 'esm',
    external: ['react'],
    write: false,
    logLevel: 'silent',
  });
  return outputFiles[0].text.replace(/import"[^"]*";/g, '').trim().length;
}

const parts = [
  { name: 'worker.js', entry: 'worker.js', what: 'the engine, in the worker (loaded when files are opened)' },
  { name: 'index.js', entry: 'index.js', what: 'what the page loads to start the worker' },
  { name: 'react.js', entry: 'react.js', what: 'the hooks, with the page-side code they use' },
  { name: 'engine.js', entry: 'engine.js', what: 'the engine in the page (tests, small data)' },
];
const sizes = {};
for (const part of parts) sizes[part.name] = { ...(await bundle(part.entry)), idle: await unused(part.entry) };

const table = [
  '| Entry | What it is | Minified (bytes) | Gzipped (bytes) |',
  '|---|---|---:|---:|',
  ...parts.map((part) => `| ${part.name} | ${part.what} | ${sizes[part.name].minified} | ${sizes[part.name].gzipped} |`),
].join('\n');
console.log(table);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Size of each entry\n\n${table}\n`);
console.log(`\nAn unused import adds ${Object.values(sizes).reduce((sum, size) => sum + size.idle, 0)} bytes.`);

// Budgets. The plan guessed 30 to 50 KB gzipped for the worker, before it was written; built, it is about 21 KB.
// Every number below is the measured size plus a little room, and a change that passes one needs a reason
// written here. Milestone 4 added the chart reducers to the worker (+1.9 KB) and four hooks to react.js (+1.3 KB).
// The third review (HL-104, HL-106, HL-107) added about 0.5 KB to the worker: histogram bins for numbers past 2^53 and for the
// biggest and smallest doubles, and a day, week or month the clocks go back across being two candles (so each candle's interval
// holds exactly the rows it counts). The worker went from 24 KB to 25 KB for that, the engine in the page by half a KB.
// The two decimal scale fixes after 0.2.0 (issues 8 and 9) put the engine in the page 29 bytes over, so it has 0.25 KB more.
// Named search columns and the line numbers of rejected CSV records took the worker to 25.2 KB and the engine in the page to 24.8 KB.
// Keeping the named search columns' text, so that a search does not read the file again, took them to 25.6 and 25.2 KB.
// Choosing which groups a limit keeps, and narrowing a search that only grew, took them to 26.0 and 25.6 KB.
// Opening other files in the same engine afresh, and ordering groups whose totals pass the largest number, put the
// engine in the page 54 bytes over, so it has 0.1 KB more.
// Refusing reads overtaken by a newer file, and binary files named .csv, took 0.2 KB more in both. Ranking a text column's
// values before a sort (when it has 50,000 or fewer), which makes that more than twice as fast on a million rows, took the worker to 26.5 and the engine to 26.0 KB.
// Counting the ranked rows into place, so a sort by one text column compares nothing, and writing export lines faster took them
// to 26.8 and 26.3 KB. Sorting numbers without comparing them (four times faster), and faster JSON checking and CSV splitting,
// took them to 27.1 and 26.7 KB. Taking a filtered order from the sorted one, and refusing to make room for search text,
// took them to 27.3 and 26.8 KB.
const budget = {
  worker: 27.3 * 1024,
  index: 3.5 * 1024,
  react: 6.2 * 1024,
  engine: 26.8 * 1024,
};

const problems = [];
for (const part of parts) {
  if (sizes[part.name].idle > 0) problems.push(`An unused import of ${part.name} adds ${sizes[part.name].idle} bytes: something runs when imported.`);
}
for (const [name, limit] of [['worker.js', budget.worker], ['index.js', budget.index], ['react.js', budget.react], ['engine.js', budget.engine]]) {
  if (sizes[name].gzipped > limit) problems.push(`${name} is ${sizes[name].gzipped} bytes gzipped (budget ${limit}).`);
}
// The page's part must not carry the engine: it is what makes the first load small.
if (sizes['index.js'].gzipped * 4 > sizes['worker.js'].gzipped) {
  problems.push(`index.js (${sizes['index.js'].gzipped} bytes) is more than a quarter of worker.js (${sizes['worker.js'].gzipped}): the engine may have moved into the page's part.`);
}
// The worker has no React and the page's entry has none either; only the hooks do.
for (const name of ['worker.js', 'index.js', 'engine.js']) {
  if (sizes[name].imports.includes('react')) problems.push(`${name} imports React: only react.js may.`);
}

// What the published files must contain: a bundler finds the worker by this exact form, and it has to name a file that exists.
const files = readdirSync(dist).filter((name) => name.endsWith('.js'));
const reference = /new URL\(\s*["']\.\/worker\.js["']\s*,\s*import\.meta\.url\s*\)/;
if (!files.some((name) => reference.test(readFileSync(`${dist}/${name}`, 'utf8')))) {
  problems.push('No built file starts the worker with new URL("./worker.js", import.meta.url): a bundler would not find it.');
}
if (!files.includes('worker.js')) problems.push('dist/worker.js is missing.');
if (problems.length > 0) {
  console.error(`\n${problems.join('\n')}`);
  process.exitCode = 1;
}
