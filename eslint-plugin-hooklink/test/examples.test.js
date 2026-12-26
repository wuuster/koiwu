// Every @example in the packages' specs is code an agent copies, so it has to pass the rules itself.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import plugin from '../src/index.js';

const linter = new Linter();
const config = [
  { files: ['**/*.tsx'], languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } },
  { files: ['**/*.tsx'], ...plugin.configs.recommended },
];

for (const dir of ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data', 'react-hooklink-ai']) {
  const file = new URL(`../../${dir}/docs/spec.json`, import.meta.url);
  test(`${dir}'s spec examples pass the rules`, { skip: !existsSync(file) && 'no spec' }, () => {
    const spec = JSON.parse(readFileSync(file, 'utf8'));
    const found = spec.exports
      .filter((e) => e.example)
      .flatMap((e) => linter.verify(e.example, config, `${e.name}.tsx`).map((m) => `${e.name}: ${m.ruleId ?? 'parse'}: ${m.message}`));
    assert.deepEqual(found, []);
  });
}
