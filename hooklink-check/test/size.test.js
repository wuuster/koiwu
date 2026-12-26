// hooklink size, measured on a small project that imports from the repository's own built packages.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { formatSize, formatSizeMarkdown, importsIn, size } from '../src/size.js';
import { parseSizeArgs } from '../src/size-cli.js';

const fixture = fileURLToPath(new URL('./fixtures/size', import.meta.url));
const code = `import { useDebounce, useLocalStorage as useSaved } from '@koiwu/react-hooklink';
import { type Form, useForm } from '@koiwu/react-hooklink';
import type { FieldProps } from '@koiwu/react-hooklink';
import * as table from '@koiwu/react-hooklink-ui/table';
import { useState } from 'react';`;

test('finds the Hooklink values a file imports, with or without TypeScript', () => {
  const expected = [
    { name: 'useDebounce', source: '@koiwu/react-hooklink' },
    { name: 'useLocalStorage', source: '@koiwu/react-hooklink' },
    { name: 'useForm', source: '@koiwu/react-hooklink' },
    { name: '*', source: '@koiwu/react-hooklink-ui/table' },
  ];
  assert.deepEqual(importsIn(code, ts), expected);
  // The plain reading keeps `type Form` out too.
  assert.deepEqual(importsIn(code, undefined), expected);
});

test("measures each import the project makes, and what React Native's Metro would load", async () => {
  const result = await size(fixture);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.rows.map((r) => r.name).sort(), ['useBoolean', 'useDebounce', 'useLocalStorage']);
  for (const row of result.rows) {
    assert.ok(row.gzipped > 0 && row.minified >= row.gzipped, row.name);
    assert.deepEqual(row.files, ['src/app.tsx']);
  }
  const debounce = result.rows.find((r) => r.name === 'useDebounce');
  // From the main entry Metro keeps everything; from its own path, only the hook.
  assert.equal(debounce.alone, '@koiwu/react-hooklink/useDebounce');
  assert.ok(debounce.metroAlone < debounce.metro / 10);
  const boolean = result.rows.find((r) => r.name === 'useBoolean');
  assert.equal(boolean.source, '@koiwu/react-hooklink/useBoolean');
  assert.equal(boolean.alone, undefined);
  assert.ok(boolean.metro < debounce.metro / 10);
  assert.ok(result.total.gzipped >= Math.max(...result.rows.map((r) => r.gzipped)));
  assert.match(formatSize(result), /Metro alone/);
  assert.match(formatSizeMarkdown(result), /^### Hooklink size/);
});

test('flags an import over the budget its spec sets', async () => {
  const specs = [
    {
      specVersion: 1,
      package: '@koiwu/react-hooklink',
      version: '1.6.0',
      exports: [
        { name: 'useDebounce', kind: 'hook', import: '@koiwu/react-hooklink', status: 'stable', signature: 'x', size: { budget: 20 } },
        { name: 'useLocalStorage', kind: 'hook', import: '@koiwu/react-hooklink', status: 'stable', signature: 'x', size: { budget: 5000 } },
      ],
    },
  ];
  const result = await size(fixture, { specs, only: ['useDebounce', 'useLocalStorage'] });
  assert.deepEqual(
    result.rows.map((r) => [r.name, r.over]),
    [
      ['useLocalStorage', false],
      ['useDebounce', true],
    ],
  );
  assert.match(formatSize(result), /Over budget: useDebounce \(\d+ of 20\)/);
});

test('measures every export with --all, and reads its options', async () => {
  assert.deepEqual(parseSizeArgs(['app', '--all', '--only', 'useForm,useDebounce', '--json']), { root: 'app', options: { only: ['useForm', 'useDebounce'], all: true, json: true } });
  assert.throws(() => parseSizeArgs(['--src']), /needs a value/);
  const result = await size(fixture, { all: true, only: ['useForm', 'DataTable'] });
  assert.deepEqual(result.rows.map((r) => r.name), ['DataTable', 'useForm']);
});

test('a name asked for and not imported is a problem, so the command fails', async () => {
  const result = await size(fixture, { only: ['useDebounce', 'useNothing'] });
  assert.deepEqual(result.rows.map((r) => r.name), ['useDebounce']);
  assert.match(result.problems.join(' '), /not measured: useNothing/);
});

test("the reason is kept when a bundler's error starts with a blank line", async () => {
  // Like esbuild's when it was installed for another processor.
  const dir = mkdtempSync(join(tmpdir(), 'hooklink-size-'));
  const put = (path, text) => {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  put('node_modules/esbuild/package.json', '{ "name": "esbuild", "type": "module", "exports": "./main.js" }');
  put('node_modules/esbuild/main.js', "export const build = async () => { throw new Error('\\nwrong platform\\nmore'); };");
  put('src/a.js', "import { useDebounce } from '@koiwu/react-hooklink';\n");
  const result = await size(dir, { specs: [{ package: '@koiwu/react-hooklink', exports: [] }] });
  assert.deepEqual(result.problems, ['useDebounce from @koiwu/react-hooklink could not be bundled: wrong platform']);
});
