import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { grade } from './grade.mjs';

test('grading overlaps both commands and keeps all three failures', async (t) => {
  const app = mkdtempSync(join(tmpdir(), 'grade-'));
  t.after(() => rmSync(app, { recursive: true, force: true }));
  for (const dir of ['node_modules/.bin', 'src', 'hidden']) mkdirSync(join(app, dir), { recursive: true });
  writeFileSync(join(app, 'hidden/setup.ts'), '');

  // Each command must see the other start before it exits. Avoid asserting a machine-specific speed.
  for (const [command, other] of [['tsc', 'vitest'], ['vitest', 'tsc']]) {
    writeFileSync(join(app, 'node_modules/.bin', command), `#!/usr/bin/env node
const { existsSync, writeFileSync } = require('node:fs');
writeFileSync('.grade/${command}.started', '');
setTimeout(() => { throw Error('${other} never started'); }, 5000).unref();
const poll = setInterval(() => {
  if (!existsSync('.grade/${other}.started')) return;
  clearInterval(poll);
  console.error('${command} failed');
  process.exitCode = 1;
}, 10);
`, { mode: 0o755 });
  }

  const { pass, checks } = await grade(app, { dir: app, requiresImports: ['missing.css'] });
  assert.equal(pass, false);
  assert.deepEqual(checks.types, { pass: false, output: 'tsc failed\n' });
  assert.deepEqual(checks.tests, { pass: false, output: 'vitest failed\n' });
  assert.deepEqual(checks.imports, { pass: false, problems: ['does not import missing.css'] });
  assert.equal(existsSync(join(app, '.grade')), false);
});
