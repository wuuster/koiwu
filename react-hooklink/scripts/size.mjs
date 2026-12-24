// Reports what each export costs an app that imports only it, and fails if
// unused code stops being left out. Run `npm run build` first.
import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const names = Object.keys(await import('@koiwu/react-hooklink'));

/** Bundles `code` the way an app would, with React left out. */
async function bundle(code) {
  const { outputFiles } = await build({
    stdin: { contents: code, resolveDir: root },
    bundle: true,
    minify: true,
    format: 'esm',
    external: ['react'],
    write: false,
    logLevel: 'silent',
  });
  // Import lines for React are dropped: an app already has React, so only
  // hooklink's own code is counted.
  const output = outputFiles[0].text.replace(/import(\{[^}]*\}from)?"react";/g, '').trim();
  return { minified: output.length, gzipped: output ? gzipSync(output).length : 0 };
}

const only = (list) => bundle(`export { ${list.join(', ')} } from '@koiwu/react-hooklink';`);
const nothing = await bundle(`import '@koiwu/react-hooklink';`);
const everything = await only(names);
const rows = await Promise.all(names.map(async (name) => ({ name, ...(await only([name])) })));
rows.sort((a, b) => b.gzipped - a.gzipped);

const table = [
  '| Import | Minified (bytes) | Gzipped (bytes) |',
  '|---|---:|---:|',
  ...rows.map((row) => `| ${row.name} | ${row.minified} | ${row.gzipped} |`),
  `| **everything** | ${everything.minified} | ${everything.gzipped} |`,
].join('\n');

console.log(table);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Size of each import\n\n${table}\n`);
}
console.log(`\nAn unused import adds ${nothing.minified} bytes.`);

// The budgets are in the spec: spec/notes/react-hooklink.json gives every export the same budget, and a few their
// own, each with a reason. An exception has to go as soon as the export fits again, so a raised limit can never be
// silent. The spec generator copies them into docs/spec.json, where hooklink-size and agents read them.
const notes = JSON.parse(readFileSync(new URL('../../spec/notes/react-hooklink.json', import.meta.url), 'utf8'));
const LIMIT = notes.$size.budget;
const exceptions = Object.fromEntries(
  Object.entries(notes)
    .filter(([name, note]) => !name.startsWith('$') && note.size && note.size.budget !== LIMIT)
    .map(([name, note]) => [name, { max: note.size.budget, reason: note.size.reason }]),
);

// Limits, so that a change that bloats the package fails the checks.
const problems = [];
for (const [name, { max, reason }] of Object.entries(exceptions)) {
  const row = rows.find((candidate) => candidate.name === name);
  if (!row) problems.push(`${name} has a size exception but is not exported.`);
  else if (!reason) problems.push(`The size exception for ${name} has no reason.`);
  else if (row.gzipped <= LIMIT) problems.push(`${name} now fits in ${LIMIT} bytes: remove its size from spec/notes/react-hooklink.json.`);
  else if (row.gzipped > max) problems.push(`${name} is ${row.gzipped} bytes gzipped (exception ${max}).`);
}
if (nothing.minified > 0) {
  problems.push(`An unused import adds ${nothing.minified} bytes: something runs when imported.`);
}
// useElement is a single useState call. If it grows, unused code is coming with it.
const canary = rows.find((row) => row.name === 'useElement');
if (canary.minified > 120) {
  problems.push(`useElement alone is ${canary.minified} bytes (limit 120): unused code is included.`);
}
for (const row of rows) {
  if (row.gzipped > LIMIT && !exceptions[row.name]) {
    problems.push(`${row.name} is ${row.gzipped} bytes gzipped (limit ${LIMIT}).`);
  }
}
for (const [name, { max, reason }] of Object.entries(exceptions)) {
  console.log(`Exception: ${name} may use up to ${max} bytes gzipped. ${reason}`);
}
if (problems.length > 0) {
  console.error(`\n${problems.join('\n')}`);
  process.exitCode = 1;
}
