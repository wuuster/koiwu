import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Linter } from 'eslint';
import plugin from '../src/index.js';

const count = (rule, code) => new Linter().verify(code, [{ plugins: { hooklink: plugin }, rules: { [`hooklink/${rule}`]: 'error' } }]).length;
const core = "import { inspector } from '@koiwu/react-hooklink';\n";
const data = "import { useDataSummary } from '@koiwu/react-hooklink-data/react';\n";

describe('inspector-in-production', () => {
  it('reads which way the check goes', () => {
    for (const code of [
      'inspector.enable();',
      'if (!import.meta.env.DEV) inspector.enable();',
      "if (process.env.NODE_ENV === 'production') inspector.enable();",
      'if (import.meta.env.DEV) {} else inspector.enable();',
      'import.meta.env.DEV || inspector.enable();',
      'if (import.meta.env.DEV || flag) inspector.enable();',
    ]) assert.equal(count('inspector-in-production', core + code), 1, code);
    for (const code of [
      'if (import.meta.env.DEV) inspector.enable();',
      "if (process.env.NODE_ENV !== 'production') inspector.enable();",
      'if (!import.meta.env.PROD && flag) inspector.enable();',
      '__DEV__ && inspector.enable();',
      'export function f() { if (!import.meta.env.DEV) return; inspector.enable(); }',
    ]) assert.equal(count('inspector-in-production', core + code), 0, code);
  });

  it('covers the single-export path', () => {
    assert.equal(count('inspector-in-production', "import { inspector } from '@koiwu/react-hooklink/inspector';\ninspector.enable();"), 1);
  });
});

describe('decimal-without-scale', () => {
  it("leaves another library's decimal alone", () => {
    assert.equal(count('decimal-without-scale', "const o = { type: 'decimal' }; grid({ columns: { price: 'decimal' } });"), 0);
  });
});

describe('sum-as-number', () => {
  it('follows destructuring, brackets and arithmetic', () => {
    for (const code of ['const { sum } = s; Number(sum);', 'const { mean: m } = s; m * 1;', "Number(s['sum']);", 's.sum - 0;']) {
      assert.equal(count('sum-as-number', data + code), 1, code);
    }
    for (const code of ["s.sum + ' total';", 'const sum = 1; Number(sum);', 'Number(total);']) assert.equal(count('sum-as-number', data + code), 0, code);
  });
});
