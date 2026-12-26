#!/usr/bin/env node
// hooklink-init [folder] [--packages core,ui,data,ai] [--mcp local|hosted|none] [--codex] [--no-cursor] [--no-install]
//               [--dry-run] [--yes] [--json]
import { realpathSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { apply, formatPlan, plan } from './init.js';

const HELP = `Usage: hooklink-init [folder] [options]

Sets a project up so coding agents use Hooklink: installs the packages, adds the pointer line to AGENTS.md and
CLAUDE.md, adds a Cursor rule, adds the Hooklink MCP server for Claude Code, Cursor and (with --codex) Codex, and
turns on the Hooklink lint rules in eslint.config.js. It shows every change first and asks before it writes. Other content in those files is kept, and running it again is safe.

Options:
  --packages <list>   Which packages: core, ui, data, ai, comma-separated (default: those in package.json, or core)
  --mcp <kind>        local (the AI package's server), hosted (https://hooklink.org/mcp) or none
                      (default: local with the AI package, hosted without it)
  --codex             Add the MCP server to .codex/config.toml for Codex too (done anyway when .codex/ exists)
  --no-codex          Leave .codex/config.toml as it is
  --no-cursor         Leave out .cursor/rules/hooklink.mdc and .cursor/mcp.json
  --no-eslint         Leave the ESLint config as it is
  --no-install        Write the files but install nothing
  --dry-run           Show the changes and stop
  --yes               Make the changes without asking
  --json              Print the plan as JSON (with --dry-run, or with --yes)
  --help              Show this`;

export function parseArgs(argv) {
  const options = {};
  let root = '.';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${arg} needs a value.`);
      return v;
    };
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--packages') {
      options.packages = value().split(',').filter(Boolean);
      for (const p of options.packages) if (!['core', 'ui', 'data', 'ai'].includes(p)) throw new Error(`There is no package "${p}". Packages: core, ui, data, ai.`);
    } else if (arg === '--mcp') options.mcp = value();
    else if (arg === '--no-cursor') options.cursor = false;
    else if (arg === '--codex') options.codex = true;
    else if (arg === '--no-codex') options.codex = false;
    else if (arg === '--no-install') options.install = false;
    else if (arg === '--no-eslint') options.eslint = false;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--yes' || arg === '-y') options.yes = true;
    else if (arg === '--json') options.json = true;
    else if (arg.startsWith('-')) throw new Error(`There is no option ${arg}.`);
    else root = arg;
  }
  return { root, options };
}

async function main() {
  let parsed;
  let planned;
  try {
    parsed = parseArgs(process.argv.slice(2));
    if (parsed.options.help) return console.log(HELP);
    planned = plan(parsed.root, parsed.options);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
    return;
  }
  const { options } = parsed;
  const json = () => JSON.stringify({ ...planned, files: planned.files.map(({ before, ...f }) => f) }, null, 2);
  console.log(options.json ? json() : formatPlan(planned));
  const changes = planned.install.length > 0 || planned.files.some((f) => f.action === 'create' || f.action === 'update');
  if (!changes || options.dryRun) return;
  if (!options.yes) {
    if (!process.stdin.isTTY) {
      console.log('\nNothing was changed. Run again with --yes to make these changes.');
      return;
    }
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = (await rl.question('\nMake these changes? (y/N) ')).trim().toLowerCase();
    rl.close();
    if (answer !== 'y' && answer !== 'yes') return console.log('Nothing was changed.');
  }
  const result = apply(planned);
  if (!result.ok) {
    console.error(result.message);
    process.exitCode = 1;
    return;
  }
  console.log('\nDone. Agents in this project are now pointed at the Hooklink docs.');
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === self) await main();
