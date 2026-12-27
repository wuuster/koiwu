// Bundles one of this folder's TypeScript files and runs it: node ask/run.mjs ask/eval.ts [options]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const [entry, ...rest] = process.argv.slice(2);
if (!entry) throw new Error('Name the file to run.');
// Inside this folder, so that the packages it imports are found.
const out = mkdtempSync(join(import.meta.dirname, '.run-'));
try {
  await build({ entryPoints: [resolve(entry)], outfile: join(out, 'main.mjs'), bundle: true, packages: 'external', platform: 'node', format: 'esm', target: 'node22', logLevel: 'error' });
  process.exitCode = spawnSync(process.execPath, [join(out, 'main.mjs'), ...rest], { stdio: 'inherit' }).status ?? 1;
} finally {
  rmSync(out, { recursive: true, force: true });
}
