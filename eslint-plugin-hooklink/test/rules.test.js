import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import plugin from '../src/index.js';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
});
const { rules } = plugin;

tester.run('decimal-without-scale', rules['decimal-without-scale'], {
  valid: [
    "const c = { amount: { type: 'decimal', scale: 2 } };",
    "const c = { amount: { type: 'number' } };",
    "const c = { ...base, type: 'decimal' };",
    "const c = { columns: { name: 'text' } };",
  ],
  invalid: [
    { code: "openFile(file, { columns: { amount: { type: 'decimal' } } });", errors: [{ messageId: 'missing' }] },
    { code: "openFile(file, { columns: { amount: 'decimal' } });", errors: [{ messageId: 'shorthand' }] },
    { code: "const spec = { 'type': 'decimal' };", errors: [{ messageId: 'missing' }] },
  ],
});

tester.run('missing-stylesheet', rules['missing-stylesheet'], {
  valid: [
    "import { TextField } from '@koiwu/react-hooklink-ui/forms';\nimport '@koiwu/react-hooklink-ui/forms.css';",
    "import type { TextFieldProps } from '@koiwu/react-hooklink-ui/forms';",
    "import { type TextFieldProps, MAX_WIDTH } from '@koiwu/react-hooklink-ui/forms';",
    "import { useStreamAnnouncer } from '@koiwu/react-hooklink-ai';",
    { code: "import { DataTable } from '@koiwu/react-hooklink-ui/table';", settings: { hooklink: { stylesheets: ['@koiwu/react-hooklink-ui/table.css'] } } },
    "import { useDebounce } from '@koiwu/react-hooklink';",
  ],
  invalid: [
    { code: "import { TextField } from '@koiwu/react-hooklink-ui/forms';", errors: [{ messageId: 'missing' }] },
    { code: "import * as forms from '@koiwu/react-hooklink-ui/forms';", errors: [{ messageId: 'missing' }] },
    { code: "import { ToolCall } from '@koiwu/react-hooklink-ai';\nimport '@koiwu/react-hooklink-ui/forms.css';", errors: [{ messageId: 'missing' }] },
  ],
});

tester.run('inspector-in-production', rules['inspector-in-production'], {
  valid: [
    "import { inspector } from '@koiwu/react-hooklink';\nif (import.meta.env.DEV) inspector.enable();",
    "import { inspector } from '@koiwu/react-hooklink';\nprocess.env.NODE_ENV !== 'production' && inspector.enable();",
    "import { inspector as hl } from '@koiwu/react-hooklink';\nif (import.meta.env.DEV) { hl.enable(); }",
    'inspector.enable();',
  ],
  invalid: [
    { code: "import { inspector } from '@koiwu/react-hooklink';\ninspector.enable();", errors: [{ messageId: 'production' }] },
    { code: "import { inspector as hl } from '@koiwu/react-hooklink';\nif (ready) hl.enable();", errors: [{ messageId: 'production' }] },
  ],
});

tester.run('sum-as-number', rules['sum-as-number'], {
  valid: [
    "import { useDataSummary } from '@koiwu/react-hooklink-data/react';\nconst text = stats.sum;",
    'const n = Number(order.sum);',
    "import { useDataSummary } from '@koiwu/react-hooklink-data/react';\nconst n = Number(row.count);",
  ],
  invalid: [
    { code: "import { useDataSummary } from '@koiwu/react-hooklink-data/react';\nconst n = Number(stats.sum);", errors: [{ messageId: 'rounded' }] },
    { code: "import { useDataAnswer } from '@koiwu/react-hooklink-ai/data';\nconst n = parseFloat(s?.mean);", errors: [{ messageId: 'rounded' }] },
    { code: "import { useDataSummary } from '@koiwu/react-hooklink-data/react';\nconst n = +stats.mean;", errors: [{ messageId: 'rounded' }] },
  ],
});

tester.run('prefer-use-debounce', rules['prefer-use-debounce'], {
  valid: [
    "import { useEffect } from 'react';\nuseEffect(() => { const id = setInterval(tick, 1000); return () => clearInterval(id); }, []);",
    "import { useEffect } from 'react';\nuseEffect(() => { const id = setTimeout(() => alert('hi'), 300); return () => clearTimeout(id); }, [value]);",
    "import { useEffect } from 'react';\nuseEffect(() => { const id = setTimeout(() => setLoading(false), 2000); return () => clearTimeout(id); }, []);",
    "import { useEffect } from 'react';\nuseEffect(() => { const t = setTimeout(() => setCall((c) => ({ ...c, state: 'done' })), 700); return () => clearTimeout(t); }, [call.state]);",
  ],
  invalid: [
    {
      code: "import { useEffect, useState } from 'react';\nfunction Search({ text }) {\n  const [query, setQuery] = useState(text);\n  useEffect(() => {\n    const id = setTimeout(() => setQuery(text), 300);\n    return () => clearTimeout(id);\n  }, [text]);\n  return query;\n}",
      errors: [{ messageId: 'prefer' }],
    },
    {
      code: "import React from 'react';\nReact.useEffect(() => { const t = window.setTimeout(() => setValue(v), 200); return () => { window.clearTimeout(t); }; }, [v]);",
      errors: [{ messageId: 'prefer' }],
    },
  ],
});

describe('the plugin', () => {
  it('turns every rule on in both presets: recommended with errors only for wrong results and crashes, strict all errors', () => {
    const all = Object.keys(rules).map((r) => `hooklink/${r}`).sort();
    assert.deepEqual(Object.keys(plugin.configs.recommended.rules).sort(), all);
    const errors = Object.entries(plugin.configs.recommended.rules).filter(([, level]) => level === 'error').map(([rule]) => rule).sort();
    assert.deepEqual(errors, ['hooklink/decimal-without-scale', 'hooklink/no-browser-only-in-ssr', 'hooklink/no-web-only-in-native', 'hooklink/sum-as-number']);
    assert.deepEqual(Object.keys(plugin.configs.strict.rules).sort(), all);
    assert.ok(Object.values(plugin.configs.strict.rules).every((level) => level === 'error'));
  });

  it('carries the version in package.json', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.equal(plugin.meta.version, pkg.version);
  });

  it('uses the same ids as the traps in the spec', () => {
    const ids = new Set();
    for (const file of ['react-hooklink', 'react-hooklink-data']) {
      const notes = JSON.parse(readFileSync(new URL(`../../spec/notes/${file}.json`, import.meta.url), 'utf8'));
      for (const note of Object.values(notes)) for (const trap of note.traps ?? []) ids.add(trap.id);
    }
    for (const rule of ['decimal-without-scale', 'inspector-in-production', 'sum-as-number']) assert.ok(ids.has(rule), rule);
  });
});
