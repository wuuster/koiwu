// The `hooklink-mcp` command. Run it in a project: it answers from the Hooklink docs installed there.
//   hooklink-mcp [--root <project folder>]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { handle } from './server';

const at = process.argv.indexOf('--root');
const root = resolve(at >= 0 ? (process.argv[at + 1] ?? '.') : process.cwd());
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  const reply = handle(line, root, version);
  if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
});
