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
