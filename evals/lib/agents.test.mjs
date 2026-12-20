import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invalidReason, isDocsPath, parseClaude, parseCodex } from './agents.mjs';

const lines = (...events) => events.map((e) => JSON.stringify(e)).join('\n');

test('a search of a docs folder, or a docs page found by a search, counts as reading the docs', () => {
  assert.equal(isDocsPath('node_modules/@koiwu/react-hooklink/docs'), true);
  assert.equal(isDocsPath('node_modules/@koiwu/react-hooklink/docs/hooks/useDebounce.md'), true);
  assert.equal(isDocsPath('node_modules/@koiwu/react-hooklink-data/AGENTS.md'), true);
  assert.equal(isDocsPath('node_modules/@koiwu/react-hooklink/README.md'), false);
  assert.equal(isDocsPath('node_modules/@koiwu/react-hooklink/dist/docsy.d.ts'), false);
});

test('parseClaude reads tool calls, their results, errors and usage', () => {
  const out = parseClaude(
    lines(
      { type: 'assistant', message: { content: [{ type: 'tool_use', input: { pattern: 'debounce', path: '/app/node_modules/@koiwu/react-hooklink/docs' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', content: '/app/node_modules/@koiwu/react-hooklink/docs/hooks/useDebounce.md:3: Returns' }] } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', input: { command: 'npm test' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', is_error: true, content: 'exit 1' }] } },
      { type: 'result', usage: { input_tokens: 10, cache_read_input_tokens: 5, output_tokens: 7 }, total_cost_usd: 0.12, num_turns: 3, modelUsage: { 'claude-x': {} } },
    ),
  );
  assert.deepEqual(out.opened, ['node_modules/@koiwu/react-hooklink/docs']);
  assert.deepEqual(out.seen, ['node_modules/@koiwu/react-hooklink/docs/hooks/useDebounce.md']);
  assert.equal(out.toolCalls, 2);
  assert.equal(out.toolErrors, 1);
  assert.deepEqual(out.tokens, { input: 15, output: 7 });
  assert.equal(out.costUsd, 0.12);
  assert.equal(out.model, 'claude-x');
});

test('parseCodex counts failed commands and notices a sandbox that could not start', () => {
  const out = parseCodex(
    lines(
      { type: 'item.completed', item: { type: 'command_execution', command: 'cat node_modules/@koiwu/react-hooklink/AGENTS.md', aggregated_output: 'sandbox-exec: sandbox_apply: Operation not permitted', exit_code: 71, status: 'failed' } },
      { type: 'item.completed', item: { type: 'agent_message', text: 'I could not read the files.' } },
      { type: 'turn.completed', usage: { input_tokens: 1000, output_tokens: 50 } },
    ),
  );
  assert.equal(out.toolCalls, 1);
  assert.equal(out.toolErrors, 1);
  assert.equal(out.sandboxBlocked, true);
  assert.deepEqual(out.opened, ['node_modules/@koiwu/react-hooklink/AGENTS.md']);
  assert.deepEqual(out.tokens, { input: 1000, output: 50 });
});

test('runs that never started, or whose tools all failed, are left out', () => {
  const ok = { agent: 'claude', tokens: { input: 100, output: 10 }, toolCalls: 4, toolErrors: 1, sandboxBlocked: false, error: null };
  assert.equal(invalidReason(ok), null);
  assert.match(invalidReason({ ...ok, tokens: { input: 0, output: 0 }, error: '401 expired' }), /^never started: 401/);
  assert.match(invalidReason({ ...ok, toolErrors: 4 }), /^tools failed: all 4/);
  assert.match(invalidReason({ ...ok, agent: 'codex', sandboxBlocked: true }), /sandbox could not start/);
  assert.equal(invalidReason({ agent: 'reference', tokens: null }), null);
  // Results written before tool counts were recorded still count, unless nothing ran.
  assert.equal(invalidReason({ agent: 'codex', tokens: { input: 5, output: 5 } }), null);
});
