import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { docsPath, entries, exampleCode, firstParagraph, kindOf, stylesheetFor, validate } from './spec.mjs';

const schema = JSON.parse(readFileSync(new URL('../spec/schema.json', import.meta.url), 'utf8'));
const pkg = {
  name: '@koiwu/react-hooklink-ui',
  exports: {
    './forms': { types: './dist/forms.d.ts', import: './dist/forms.js' },
    './forms.css': { types: './dist/forms.css.d.ts', default: './dist/forms.css' },
    './package.json': './package.json',
  },
};

test('entries lists only the import paths that hold code', () => {
  assert.deepEqual(entries(pkg), [{ import: '@koiwu/react-hooklink-ui/forms', sub: './forms', types: './dist/forms.d.ts' }]);
  assert.equal(stylesheetFor(pkg, './forms'), '@koiwu/react-hooklink-ui/forms.css');
  assert.equal(stylesheetFor(pkg, './table'), undefined);
});

test('doc comment parts', () => {
  assert.equal(firstParagraph('Returns a value\nonce it settles.\n\nMore.'), 'Returns a value once it settles.');
  assert.equal(exampleCode('```tsx\nconst a = 1;\n```'), 'const a = 1;');
  assert.equal(docsPath('node_modules /@koiwu/react-hooklink/docs/hooks/useDebounce.md', '@koiwu/react-hooklink'), 'docs/hooks/useDebounce.md');
  assert.equal(docsPath('https://example.com', '@koiwu/react-hooklink'), undefined);
});

test('kinds', () => {
  const value = { class: false, function: true, typeOnly: false };
  assert.equal(kindOf('useDebounce', value, true), 'hook');
  assert.equal(kindOf('TextField', value, true), 'component');
  assert.equal(kindOf('cx', value, true), 'function');
  assert.equal(kindOf('MAX_WIDTH', { ...value, function: false }, false), 'constant');
  assert.equal(kindOf('Form', { class: false, function: false, typeOnly: true }, false), 'type');
  assert.equal(kindOf('DataError', { class: true, function: false, typeOnly: false }, true), 'class');
});

test('the schema accepts a good spec and names what is wrong with a bad one', () => {
  const good = { specVersion: 1, package: '@koiwu/react-hooklink', version: '1.6.0', exports: [{ name: 'useDebounce', kind: 'hook', import: '@koiwu/react-hooklink', status: 'stable', signature: 'function useDebounce<T>(value: T, delay: number): T', traps: [{ id: 'unstable-value', text: 'x' }] }] };
  assert.deepEqual(validate(schema, good), []);
  const bad = { ...good, specVersion: 2, exports: [{ ...good.exports[0], kind: 'widget', extra: true, traps: [{ id: 'Bad Id', text: 'x' }] }] };
  assert.deepEqual(validate(schema, bad), [
    'spec.specVersion must be 1',
    'spec.exports[0].kind must be one of hook, component, function, class, constant, type',
    'spec.exports[0].traps[0].id does not match ^[a-z0-9]+(-[a-z0-9]+)*$',
    'spec.exports[0].extra is not a spec field',
  ]);
});

test('every committed spec is valid against the schema', () => {
  for (const dir of ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data', 'react-hooklink-ai']) {
    const spec = JSON.parse(readFileSync(new URL(`../${dir}/docs/spec.json`, import.meta.url), 'utf8'));
    assert.deepEqual(validate(schema, spec), [], dir);
  }
});
