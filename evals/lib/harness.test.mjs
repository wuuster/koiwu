// The parts of the harness that only a paid run would otherwise exercise. No agent is started.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseClaude } from './agents.mjs';
import { loadTasks, namesIn, pickTasks, tarballArm } from './common.mjs';

test('the mcp arm uses the baseline install, and pointer the bundled one', () => {
  assert.deepEqual(['baseline', 'bundled', 'pointer', 'mcp'].map(tarballArm), ['baseline', 'bundled', 'bundled', 'baseline']);
});

test('the AI prompts name no API, and names are found when there', () => {
  for (const task of loadTasks().filter((t) => t.noNames)) assert.deepEqual(namesIn(task.prompt), [], task.id);
  assert.equal(namesIn('Use useDataAnswer in src/App.tsx from Hooklink').length, 3);
  assert.equal(pickTasks('dev13').length, 18);
});

test('MCP calls are counted with what they returned', () => {
  const events = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'mcp__hooklink__find_hook', input: {} }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'a', content: [{ type: 'text', text: '12345678' }] }] } },
  ];
  const parsed = parseClaude(events.map((e) => JSON.stringify(e)).join('\n'));
  assert.deepEqual([parsed.mcpCalls, parsed.mcpChars], [1, 8]);
});

test('the report puts regressions first and reports the MCP arm and the previous release', () => {
  const root = mkdtempSync(join(tmpdir(), 'report-'));
  const folder = (name, arm, cost, extra = {}, version = '1') => {
    const dir = join(root, name);
    mkdirSync(dir);
    writeFileSync(join(dir, 'meta.json'), JSON.stringify({ agent: 'claude', agentVersion: version, arm, install: { installed: [] }, repeats: 2 }));
    const rows = ['t1', 't2'].flatMap((task) => [1, 2].map((repeat) => ({ task, repeat, agent: 'claude', arm, area: 'ai', heldOut: false, pass: true, costUsd: cost, turns: 3, ms: 1000, model: 'm', tokens: { input: 1, output: 1 }, opened: [], read: [], invalid: null, ...extra })));
    writeFileSync(join(dir, 'results.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n'));
    return dir;
  };
  const report = fileURLToPath(new URL('../report.mjs', import.meta.url));
  const text = execFileSync('node', [report, folder('base', 'baseline', 1), folder('mcp', 'mcp', 2, { mcpCalls: 0, mcpChars: 0 }, '2'), folder('now', 'bundled', 0.5), '--previous', folder('then', 'bundled', 1)], { encoding: 'utf8' });
  assert.match(text, /### Regressions\n\n- claude, mcp, development tasks: cost \+100\.0%/);
  assert.match(text, /different versions of the agent/);
  assert.match(text, /Baseline passes every run of 2 task/);
  assert.match(text, /\| claude \| 4 \| 0\.0 \| 0 \| 4 \|/);
  assert.match(text, /Against the previous release[\s\S]*-50\.0% \(-50\.0% to -50\.0%\), improved/);
  rmSync(root, { recursive: true, force: true });
});

test('the report compares shared tasks against Pointer and counts every attempt toward spend', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'report-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const report = fileURLToPath(new URL('../report.mjs', import.meta.url));
  const folder = (arm, sha256, attempts) => {
    const dir = join(root, arm);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir);
    const installed = [{ name: 'pkg', version: '1', sha256 }];
    writeFileSync(join(dir, 'meta.json'), JSON.stringify({ agent: 'claude', arm, install: { installed }, repeats: 1 }));
    const run = { agent: 'claude', arm, task: 'a', area: 'ui', repeat: 1, pass: true, invalid: null, ms: 2000 };
    writeFileSync(join(dir, 'results.jsonl'), attempts.map((r) => JSON.stringify({ ...run, ...r })).join('\n'));
    return dir;
  };
  const pointer = folder('pointer', 'a', [{ costUsd: 1 }]);
  const candidate = folder('bundled', 'b', [
    { invalid: 'tools failed', pass: false, costUsd: 0.25, ms: 1000, gradeMs: 200, totalMs: 1300 },
    { costUsd: 0.5, gradeMs: 400, totalMs: 2500 },
    { invalid: 'no tokens', task: 'b', costUsd: null, ms: 3000, gradeMs: 600, totalMs: 3700 },
  ]);
  const mcp = folder('mcp', 'c', [{ task: 'c', pass: false, mcpCalls: 1, mcpChars: 40 }]);
  const server = folder('mcp-bundled', 'b', [{ task: 'c', costUsd: 0, mcpCalls: 2, mcpChars: 80 }]);
  const run = (...args) => execFileSync(process.execPath, [report, '--against', 'pointer', pointer, ...args], { encoding: 'utf8' });
  const text = run(candidate, mcp, server);
  assert.match(text, /Runs counted: 4\. Left out: 1/);
  assert.ok(text.includes('| claude | bundled | 3 | 2 | 0.750 | 1 | 2.00 | 0.40 | 2.50 |'));
  assert.ok(text.includes('| claude | mcp | 1 | 0 | – | 1 | 2.00 | – | – |'));
  assert.ok(text.includes('| All | | 6 | 2 | 1.750 | 2 |'));
  assert.match(text, /Against Pointer, per task[\s\S]*bundled, development tasks: .*cost -50\.0%/);
  assert.match(text, /Different package builds.*claude bundled pkg/);
  assert.ok(text.includes('| claude | 1 | 1.0 | 10 | 0 |'));
  assert.ok(text.includes('| claude | 1 | 2.0 | 20 | 0 |'));
  const disjoint = run(mcp);
  assert.match(disjoint, /No tasks were scored on both Pointer/);
  assert.doesNotMatch(disjoint, /Infinity|Different package builds|passed less often|Against Pointer, per task/);
  const partial = run(folder('bundled', 'a', [{ costUsd: 1 }, { task: 'b', pass: false, costUsd: 10 }]));
  assert.ok(partial.includes('| development | claude | bundled | 1 | 1 | +0.0 pts (+0.0 pts to +0.0 pts) | +0.0%'));
  assert.doesNotMatch(partial, /passed less often|-50\.0 pts/);
  // a task missing from one arm must not hide a task that got worse
  const worse = run(folder('bundled', 'b', [{ pass: false, costUsd: 1 }, { task: 'b', costUsd: 1 }]));
  assert.match(worse, /bundled passed less often than Pointer on ui: 0\.0% vs 100\.0%/);
});
