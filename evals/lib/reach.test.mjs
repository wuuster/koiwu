// The default-reach harness without an agent: the tasks, what a run records, and the summary.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadReachTasks, reachOf, REACH_ARMS } from '../reach.mjs';
import { summarise, wilson } from '../reach-report.mjs';

const specs = ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data'].map((dir) => new URL(`../../${dir}/docs/spec.json`, import.meta.url));

test('the reach tasks name no API, and every fitting export exists', async () => {
  const tasks = loadReachTasks();
  assert.ok(tasks.length >= 7);
  const { readFileSync } = await import('node:fs');
  const exported = new Set(specs.flatMap((url) => JSON.parse(readFileSync(url, 'utf8')).exports.map((e) => e.name)));
  for (const task of tasks) {
    assert.ok(task.fits.length > 0, task.id);
    for (const name of task.fits) assert.ok(exported.has(name), `${task.id}: ${name}`);
  }
  assert.deepEqual(REACH_ARMS, ['installed', 'pointer', 'plugin', 'mcp']);
});

test('a run records what the app takes from Hooklink, and whether it fits the task', () => {
  const app = mkdtempSync(join(tmpdir(), 'hooklink-reach-'));
  try {
    mkdirSync(join(app, 'src'));
    const task = { fits: ['useDebounce'] };
    writeFileSync(join(app, 'src', 'App.tsx'), "import { useState } from 'react';\nexport const App = () => null;\n");
    assert.deepEqual(reachOf(app, task), { used: false, packages: [], exports: [], fitting: [], fits: false });
    writeFileSync(join(app, 'src', 'Styles.tsx'), "import '@koiwu/react-hooklink-ui/table.css';\n");
    assert.equal(reachOf(app, task).used, false, 'a stylesheet alone');
    writeFileSync(join(app, 'src', 'Search.tsx'), "import { useDebounce, type Form } from '@koiwu/react-hooklink/useDebounce';\nimport '@koiwu/react-hooklink-ui/forms.css';\n");
    assert.deepEqual(reachOf(app, task), { used: true, packages: ['@koiwu/react-hooklink'], exports: ['useDebounce'], fitting: ['useDebounce'], fits: true });
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});

test('the summary counts valid runs by arm, in order, with intervals', () => {
  const run = (arm, task, used, fits, extra = {}) => ({ arm, task, used, fits, typechecks: true, exports: fits ? ['useDebounce'] : [], docsRead: false, mcpCalls: 0, costUsd: 0.2, invalid: null, ...extra });
  const summary = summarise([run('pointer', 'a', true, true), run('installed', 'a', false, false), run('installed', 'b', true, false), run('installed', 'a', false, false, { invalid: 'never started' })]);
  assert.deepEqual(summary.arms.map((a) => [a.arm, a.runs, a.used, a.fits, a.typed]), [['installed', 2, 1, 0, 0], ['pointer', 1, 1, 1, 1]]);
  assert.equal(summary.leftOut, 1);
  const { low, high } = wilson(5, 10);
  assert.ok(low > 0.18 && low < 0.25 && high > 0.75 && high < 0.82);
});
