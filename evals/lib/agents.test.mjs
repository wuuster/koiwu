import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invalidReason, isDocsPage, parseClaude, parseCodex, readDocs } from './agents.mjs';

const lines = (...events) => events.map((e) => JSON.stringify(e)).join('\n');

test('only AGENTS.md and pages in a docs folder are docs pages', () => {
  assert.equal(isDocsPage('node_modules/@koiwu/react-hooklink/docs/hooks/useDebounce.md'), true);
  assert.equal(isDocsPage('node_modules/@koiwu/react-hooklink-data/AGENTS.md'), true);
  assert.equal(isDocsPage('node_modules/@koiwu/react-hooklink/docs'), false);
  assert.equal(isDocsPage('node_modules/@koiwu/react-hooklink/README.md'), false);
  assert.equal(isDocsPage('node_modules/@koiwu/react-hooklink/dist/docsy.d.ts'), false);
});

test('listing a docs folder is not reading the docs; reading a page, or a search printing its lines, is', () => {
  const listing = parseClaude(
    lines(
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'Bash', input: { command: 'ls node_modules/@koiwu/react-hooklink' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'a', content: 'node_modules/@koiwu/react-hooklink/AGENTS.md\nnode_modules/@koiwu/react-hooklink/docs' } ] } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'b', name: 'Grep', input: { pattern: 'x', path: 'node_modules/@koiwu/react-hooklink/docs', output_mode: 'files_with_matches' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'b', content: 'node_modules/@koiwu/react-hooklink/docs/hooks/useDebounce.md' }] } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'c', name: 'Read', input: { file_path: '/app/node_modules/@koiwu/react-hooklink/docs/missing.md' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'c', is_error: true, content: 'File does not exist.' }] } },
    ),
  );
  assert.deepEqual(listing.read, []);
  assert.equal(readDocs(listing), false);

  const reading = parseClaude(
    lines(
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'Read', input: { file_path: '/app/node_modules/@koiwu/react-hooklink/AGENTS.md' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'a', content: '1\t# Using Hooklink' }] } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'b', name: 'Bash', input: { command: 'cd /app && sed -n 1,40p node_modules/@koiwu/react-hooklink-ui/docs/styling.md' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'b', content: '# Styling' }] } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'c', name: 'Grep', input: { pattern: 'scale', path: 'node_modules/@koiwu', output_mode: 'content' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'c', content: 'node_modules/@koiwu/react-hooklink-data/docs/column-types.md:12:decimal scale' }] } },
    ),
  );
  assert.deepEqual(reading.read.sort(), [
    'node_modules/@koiwu/react-hooklink-data/docs/column-types.md',
    'node_modules/@koiwu/react-hooklink-ui/docs/styling.md',
    'node_modules/@koiwu/react-hooklink/AGENTS.md',
  ]);
  assert.equal(readDocs(reading), true);
});

test('results written before files read were recorded fall back to the files their tool calls named', () => {
  assert.equal(readDocs({ opened: ['node_modules/@koiwu/react-hooklink', 'node_modules/@koiwu/react-hooklink/docs'], seen: ['node_modules/@koiwu/react-hooklink/AGENTS.md'] }), false);
  assert.equal(readDocs({ opened: ['node_modules/@koiwu/react-hooklink/docs/hooks/useInert.md'] }), true);
});

test('parseClaude reads tool calls, their results, errors and usage', () => {
  const out = parseClaude(
    lines(
      { type: 'assistant', message: { content: [{ type: 'tool_use', input: { pattern: 'debounce', path: '/app/node_modules/@koiwu/react-hooklink/docs' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', content: '/app/node_modules/@koiwu/react-hooklink/docs/hooks/useDebounce.md:3: Returns' }] } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', input: { command: 'npm test' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', is_error: true, content: 'exit 1' }] } },
      { type: 'result', usage: { input_tokens: 10, cache_read_input_tokens: 5, cache_creation_input_tokens: 4, output_tokens: 7 }, total_cost_usd: 0.12, num_turns: 3, modelUsage: { 'claude-x': {} } },
    ),
  );
  assert.deepEqual(out.opened, ['node_modules/@koiwu/react-hooklink/docs']);
  assert.deepEqual(out.seen, ['node_modules/@koiwu/react-hooklink/docs/hooks/useDebounce.md']);
  assert.equal(out.toolCalls, 2);
  assert.equal(out.toolErrors, 1);
  assert.deepEqual(out.tokens, { input: 19, output: 7 });
  assert.deepEqual(out.cache, { read: 5, created: 4 });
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
  assert.deepEqual(out.read, [], 'a cat that failed read nothing');
  assert.deepEqual(out.tokens, { input: 1000, output: 50 });
});

test('parseCodex counts a file printed by a command that worked as read', () => {
  const out = parseCodex(
    lines({ type: 'item.completed', item: { type: 'command_execution', command: 'bash -lc "cat node_modules/@koiwu/react-hooklink/AGENTS.md"', aggregated_output: '# Using Hooklink', exit_code: 0, status: 'completed' } }),
  );
  assert.deepEqual(out.read, ['node_modules/@koiwu/react-hooklink/AGENTS.md']);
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
