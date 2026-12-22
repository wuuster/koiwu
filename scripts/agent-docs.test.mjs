import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSee, parse } from './agent-docs.mjs';

test('parse splits a README into sections and parts, and ignores headings inside code', () => {
  const { sections, lead } = parse(['# pkg', '', 'Lead.', '', '## A', 'Intro.', '```md', '## not a heading', '```', '### a1', 'One.', '## B', 'Two.'].join('\n'));
  assert.equal(lead.trim(), 'Lead.');
  assert.deepEqual(
    sections.map((s) => s.title),
    ['A', 'B'],
  );
  assert.match(sections[0].intro.join('\n'), /## not a heading/);
  assert.deepEqual(sections[0].parts.map((p) => p.title), ['a1']);
});

test('addSee adds a @see line to a block comment and to a one-line comment, once', () => {
  const line = '@see node_modules/x/docs/a.md';
  const block = '/**\n * Does a thing.\n */\nexport function useThing() {}\n';
  const once = addSee(block, line, 'useThing');
  assert.match(once, /\* @see node_modules\/x\/docs\/a\.md\n \*\/\nexport function useThing/);
  assert.equal(addSee(once, line, 'useThing'), once);
  const short = addSee('/** Does a thing. */\nexport function useThing() {}\n', line, 'useThing');
  assert.equal(short, '/**\n * Does a thing.\n *\n * @see node_modules/x/docs/a.md\n */\nexport function useThing() {}\n');
});

test('addSee leaves an export without a doc comment alone', () => {
  const code = 'export function useThing() {}\n';
  assert.equal(addSee(code, '@see node_modules/x/docs/a.md', 'useThing'), code);
});
