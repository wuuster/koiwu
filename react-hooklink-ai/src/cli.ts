import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { command } from './mcp/commands';
import { toolRun } from './tools';

const argv = process.argv.slice(2);
const tool = toolRun(argv, process.cwd());
if (tool) {
  const { status, error } = spawnSync(tool.file, tool.args, { stdio: 'inherit' });
  if (error) process.stderr.write(`${error.message}\n`);
  process.exitCode = status ?? 2;
} else {
  const at = argv.indexOf('--root');
  if (at >= 0 && argv[at + 1]) argv[at + 1] = resolve(argv[at + 1]!);
  const { out, code } = command(argv, process.cwd());
  (code === 0 ? process.stdout : process.stderr).write(`${out}\n`);
  // Set rather than exit, so that long output into a pipe is written whole.
  process.exitCode = code;
}
