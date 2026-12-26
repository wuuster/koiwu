import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { derivedSummary, docsPath, entries, exampleCode, exampleFile, firstParagraph, kindOf, stylesheetFor, validate } from './spec.mjs';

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

test('a pattern in the export map gives one path per built file', () => {
  const core = { name: '@koiwu/react-hooklink', exports: { '.': { types: './dist/index.d.ts', import: './dist/index.js' }, './*': { types: './dist/each/*.d.ts', import: './dist/each/*.js' } } };
  const found = entries(core, 'react-hooklink');
  assert.deepEqual(found[0], { import: '@koiwu/react-hooklink', sub: '.', types: './dist/index.d.ts' });
  // Run after a build: the core package's dist/each/ holds one declaration file per path.
  const debounce = found.find((e) => e.import === '@koiwu/react-hooklink/useDebounce');
  assert.deepEqual(debounce, { import: '@koiwu/react-hooklink/useDebounce', sub: './useDebounce', types: './dist/each/useDebounce.d.ts', each: true });
  assert.ok(!found.some((e) => e.import.endsWith('.d') || e.import.includes('chunk')));
  // Without the folder, the pattern can't be listed, and the generator says the package needs building.
  assert.equal(entries(core, 'no-such-folder').at(-1).missing, true);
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
  const good = { specVersion: 1, package: '@koiwu/react-hooklink', version: '1.6.0', exports: [{ name: 'useDebounce', kind: 'hook', import: '@koiwu/react-hooklink', status: 'stable', signature: 'function useDebounce<T>(value: T, delay: number): T', traps: [{ id: 'unstable-value', text: 'x', level: 'advisory' }] }] };
  assert.deepEqual(validate(schema, good), []);
  const removed = [{ name: 'useOld', import: '@koiwu/react-hooklink', version: '1.7.0', reason: 'A security fix.' }];
  assert.deepEqual(validate(schema, { ...good, removed }), []);
  assert.deepEqual(validate(schema, { ...good, removed: [{ ...removed[0], version: 'soon', reason: undefined }] }).length > 0, true);
  const bad = { ...good, specVersion: 2, exports: [{ ...good.exports[0], kind: 'widget', extra: true, traps: [{ id: 'Bad Id', text: 'x', level: 'sometimes', rule: 'mine' }] }] };
  assert.deepEqual(validate(schema, bad), [
    'spec.specVersion must be 1',
    'spec.exports[0].kind must be one of hook, component, function, class, constant, type',
    'spec.exports[0].traps[0].id does not match ^[a-z0-9]+(-[a-z0-9]+)*$',
    'spec.exports[0].traps[0].level must be one of required, recommended, advisory',
    'spec.exports[0].traps[0].rule does not match ^hooklink/[a-z0-9]+(-[a-z0-9]+)*$',
    'spec.exports[0].extra is not a spec field',
  ]);
});

test('a type that serves one export is summarised from its name', () => {
  const runtime = new Set(['Field', 'useField', 'useToggle']);
  assert.equal(derivedSummary('FieldProps', runtime), 'The props of Field.');
  assert.equal(derivedSummary('ToggleOptions', runtime), 'The options of useToggle.');
  assert.equal(derivedSummary('UseToggle', runtime), 'What useToggle returns.');
  assert.equal(derivedSummary('Column', runtime), undefined);
});

test('an example kept for one path wins over one kept for the package', () => {
  const examples = mkdtempSync(join(tmpdir(), 'hooklink-examples-'));
  mkdirSync(join(examples, 'pkg', 'engine'), { recursive: true });
  writeFileSync(join(examples, 'pkg', 'DataError.ts'), '');
  writeFileSync(join(examples, 'pkg', 'engine', 'DataError.ts'), '');
  assert.equal(exampleFile('pkg', 'engine', 'DataError', examples), join(examples, 'pkg', 'engine', 'DataError.ts'));
  assert.equal(exampleFile('pkg', '', 'DataError', examples), join(examples, 'pkg', 'DataError.ts'));
  assert.equal(exampleFile('pkg', 'react', 'DataError', examples), join(examples, 'pkg', 'DataError.ts'));
  assert.equal(exampleFile('pkg', '', 'Nothing', examples), undefined);
});

test('every committed spec is valid against the schema', () => {
  for (const dir of ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data', 'react-hooklink-ai']) {
    const spec = JSON.parse(readFileSync(new URL(`../${dir}/docs/spec.json`, import.meta.url), 'utf8'));
    assert.deepEqual(validate(schema, spec), [], dir);
  }
});
