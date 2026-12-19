// Reports what each export costs an app that imports only it, and fails if
// unused code stops being left out. Run `npm run build` first.
import { appendFileSync } from 'node:fs';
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

// Exceptions to the 1,024 byte rule. Each one needs a reason, and has to go as
// soon as the export fits again, so a raised limit can never be silent.
const exceptions = {
  useFocusTrap: {
    max: 1750,
    reason:
      'Keeping focus inside needs the tabbable-element finder (radio groups, hidden and inert content), ' +
      'a stack so nested traps hand control back, recovery when the focused element is removed, ' +
      'and focus restoration. Each is behaviour a smaller trap gets wrong, and the review chose correctness over size.',
  },
  useRovingTabIndex: {
    max: 1250,
    reason:
      'A group has to keep one usable Tab stop whatever happens to its items: they can be removed, disabled, ' +
      'hidden by CSS (which needs the same hidden-content check the focus trap uses), renumbered or hidden by a ' +
      'style rule as the window changes size. A smaller version left a group with no way in by keyboard.',
  },
  useAutoSave: {
    max: 1060,
    reason:
      'Saves never overlap and one trailing save carries the latest value; a failed value is not sent again by the timer or on ' +
      'unmount, but a newer one is, even when the failure arrives late; saving on unmount reads the options as they are when the ' +
      'component goes, and a turned-off hook saves nothing. Each rule is a fix for a lost or repeated write, found by review. ' +
      'Measured 1,048 bytes, 24 over, with room kept so a fix of a few bytes does not need the limit moved again; the 1,021 byte version before the fourth review could not hold them.',
  },
  useForm: {
    max: 6900,
    reason:
      'One engine behind every form hook: path-safe nested values (no prototype writes), stable keys for list items so ' +
      'messages follow their items, per-field subscriptions so one keystroke renders one field, numbered checks so a ' +
      'late answer never overwrites a newer one, server errors dropped when their field changed, drafts that skip ' +
      'passwords (nested ones too, in lists and in objects of any kind, on saving and on restoring; a row listed on its own included), a list of fields that changes without losing what was typed, a submit that clears only the draft it started under, and focus on the first invalid field. useField, useWatch and useFieldArray share it and each fit alone. ' +
      'Measured 6,276 bytes when added and 6,818 after the sixth review; the plan estimated 3 to 5 KB for all form hooks, so this is above it. ' +
      'To be trimmed once the components use the hooks and the API is frozen.',
  },
};

// Limits, so that a change that bloats the package fails the checks.
const problems = [];
for (const [name, { max, reason }] of Object.entries(exceptions)) {
  const row = rows.find((candidate) => candidate.name === name);
  if (!row) problems.push(`${name} has a size exception but is not exported.`);
  else if (!reason) problems.push(`The size exception for ${name} has no reason.`);
  else if (row.gzipped <= 1024) problems.push(`${name} now fits in 1,024 bytes: remove its exception.`);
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
  if (row.gzipped > 1024 && !exceptions[row.name]) {
    problems.push(`${row.name} is ${row.gzipped} bytes gzipped (limit 1024).`);
  }
}
for (const [name, { max, reason }] of Object.entries(exceptions)) {
  console.log(`Exception: ${name} may use up to ${max} bytes gzipped. ${reason}`);
}
if (problems.length > 0) {
  console.error(`\n${problems.join('\n')}`);
  process.exitCode = 1;
}
