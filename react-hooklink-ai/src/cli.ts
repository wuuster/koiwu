import { resolve } from 'node:path';
import { command } from './mcp/commands';

const argv = process.argv.slice(2);
const at = argv.indexOf('--root');
if (at >= 0 && argv[at + 1]) argv[at + 1] = resolve(argv[at + 1]!);
const { out, code } = command(argv, process.cwd());
(code === 0 ? process.stdout : process.stderr).write(`${out}\n`);
// Set rather than exit, so that long output into a pipe is written whole.
process.exitCode = code;
