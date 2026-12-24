#!/usr/bin/env node
// hooklink-check [folder] [--src src,app] [--project tsconfig.json] [--url http://localhost:5173]
//                [--stylesheet @koiwu/react-hooklink-ui/forms.css]... [--skip lint,types,accessibility] [--json]
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { check, formatMarkdown, formatReport } from './check.js';

const HELP = `Usage: hooklink-check [folder] [options]

Checks code built with Hooklink: the Hooklink lint rules, a type check, and an accessibility test of a page.
Exits 0 when the check passes and 1 when it fails.

Options:
  --src <folders>        Folders to lint, comma-separated (default: src)
  --project <file>       tsconfig to type check with (default: tsconfig.json)
  --url <url>            A page of the running app to test with axe-core
  --stylesheet <import>  A Hooklink stylesheet the app imports once at its root (repeatable)
  --skip <steps>         Steps to leave out: lint, types, accessibility
  --strict               Fail on warnings too: every lint rule and accessibility finding counts
  --json                 Print the report as JSON
  --markdown             Print the report as Markdown, for a pull request comment
  --help                 Show this`;

export function parseArgs(argv) {
  const options = { stylesheets: [], skip: [] };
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
    else if (arg === '--strict') options.strict = true;
    else if (arg === '--src') options.dirs = value().split(',').filter(Boolean);
    else if (arg === '--project') options.project = value();
    else if (arg === '--url') options.url = value();
    else if (arg === '--stylesheet') options.stylesheets.push(value());
    else if (arg === '--skip') options.skip.push(...value().split(',').filter(Boolean));
    else if (arg.startsWith('--')) throw new Error(`There is no option ${arg}.`);
    else root = arg;
  }
  for (const s of options.skip) if (!['lint', 'types', 'accessibility'].includes(s)) throw new Error(`There is no step "${s}". Steps: lint, types, accessibility.`);
  return { root, options };
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`${error.message}\n\n${HELP}`);
    process.exit(2);
  }
  if (parsed.options.help) {
    console.log(HELP);
    return;
  }
  const report = await check(parsed.root, parsed.options);
  console.log(parsed.options.json ? JSON.stringify(report, null, 2) : parsed.options.markdown ? formatMarkdown(report) : formatReport(report));
  process.exitCode = report.passed ? 0 : 1;
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === self) await main();
