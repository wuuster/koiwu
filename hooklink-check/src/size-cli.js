#!/usr/bin/env node
// hooklink-size [folder] [--src src,app] [--all] [--only useForm,DataTable] [--json] [--markdown]
import { appendFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatSize, formatSizeMarkdown, size } from './size.js';

const HELP = `Usage: hooklink-size [folder] [options]

Shows what each Hooklink import costs the app: gzipped with unused code dropped, as Vite, webpack and Next.js
build it, and as React Native's Metro builds it, which keeps the whole module an import names.
Exits 1 when an import is over the size budget its package sets, or nothing could be measured.

Options:
  --src <folders>   Folders whose imports to measure, comma-separated (default: src)
  --all             Measure every export of the installed Hooklink packages instead
  --only <names>    Measure only these exports, comma-separated
  --json            Print the result as JSON
  --markdown        Print the result as Markdown
  --help            Show this

In GitHub Actions the table is also added to the job summary.`;

export function parseSizeArgs(argv) {
  const options = { only: [] };
  let root = '.';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${arg} needs a value.`);
      return v;
    };
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--markdown') options.markdown = true;
    else if (arg === '--all') options.all = true;
    else if (arg === '--src') options.dirs = value().split(',').filter(Boolean);
    else if (arg === '--only') options.only.push(...value().split(',').filter(Boolean));
    else if (arg.startsWith('--')) throw new Error(`There is no option ${arg}.`);
    else root = arg;
  }
  return { root, options };
}

async function main() {
  let parsed;
  try {
    parsed = parseSizeArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`${error.message}\n\n${HELP}`);
    process.exit(2);
  }
  if (parsed.options.help) {
    console.log(HELP);
    return;
  }
  const result = await size(parsed.root, parsed.options);
  console.log(parsed.options.json ? JSON.stringify(result, null, 2) : parsed.options.markdown ? formatSizeMarkdown(result) : formatSize(result));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${formatSizeMarkdown(result)}\n`);
  const nothing = !result.rows.length && result.problems.length > 0;
  process.exitCode = nothing || result.rows.some((r) => r.over) ? 1 : 0;
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === self) await main();
