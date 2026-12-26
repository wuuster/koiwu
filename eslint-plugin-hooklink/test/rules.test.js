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

// The snippets in spec/cases/, which the MCP server's check_snippet is held to as well.
for (const id of ['decimal-without-scale', 'inspector-in-production', 'sum-as-number', 'missing-stylesheet']) {
  const { reported, clean } = JSON.parse(readFileSync(new URL(`../../spec/cases/${id}.json`, import.meta.url), 'utf8'));
  tester.run(`${id}, as check_snippet`, rules[id], { valid: clean, invalid: reported.map((code) => ({ code, errors: 1 })) });
}

const DATA = "import { openFile } from '@koiwu/react-hooklink-data';\n";
tester.run('decimal-without-scale', rules['decimal-without-scale'], {
  valid: [
    "const c = { amount: { type: 'decimal', scale: 2 } };",
    "const c = { amount: { type: 'number' } };",
    "const c = { ...base, type: 'decimal' };",
    "const c = { columns: { name: 'text' } };",
    `${DATA}const columns = { amount: { type: 'decimal', ...{ scale: 2 } } };`,
    `${DATA}const columns = { amount: { type: 'decimal', ...money() } };`,
  ],
  invalid: [
    { code: `${DATA}const columns = { amount: { 'type': 'decimal' } };`, errors: [{ messageId: 'missing' }] },
    { code: `${DATA}const money = { type: 'decimal' };\nopenFile(file, { columns: { amount: money } });`, errors: [{ messageId: 'missing' }] },
    { code: `${DATA}const money = { type: 'decimal' } satisfies ColumnSpec;`, errors: [{ messageId: 'missing' }] },
    { code: `${DATA}source.setColumnType('amount', { type: 'decimal', ...{} });`, errors: [{ messageId: 'missing' }] },
    { code: `${DATA}const columns = { amount: 'decimal' };`, errors: [{ messageId: 'shorthand' }] },
  ],
});

const SS = "import { StateSwitch } from '@koiwu/react-hooklink-ui/forms';\n";
tester.run('state-switch-options', rules['state-switch-options'], {
  valid: [
    `${SS}<StateSwitch label="Mode" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />;`,
    `${SS}<StateSwitch label="Mode" options={modes} />;`,
    `${SS}<StateSwitch label="Mode" options={[...modes]} />;`,
    "import { StateSwitch } from './mine';\n<StateSwitch options={[]} />;",
  ],
  invalid: [
    { code: `${SS}<StateSwitch label="Mode" options={[{ value: 'a', label: 'A' }]} />;`, errors: [{ message: 'StateSwitch shows 2 to 7 states and throws a RangeError with 1. For more, use a Select or a RadioGroup.' }] },
    { code: `${SS}<StateSwitch options={['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']} />;`, errors: [{ messageId: 'count' }] },
    { code: `import { StateSwitch as S } from '@koiwu/react-hooklink-ui/forms';\n<S label="Mode" options={[]} />;`, errors: [{ messageId: 'count' }] },
  ],
});

const AI = "import { StreamingText, useStreamAnnouncer } from '@koiwu/react-hooklink-ai';\n";
tester.run('stream-live-region', rules['stream-live-region'], {
  valid: [
    `${AI}function A({ text, status }) { useStreamAnnouncer(text, { status }); return <p>{text}</p>; }`,
    `${AI}function A({ text, status }) { return <div><StreamingText text={text} status={status} /></div>; }`,
    `${AI}function A({ text, status }) { return <div aria-live="polite"><StreamingText text={text} status={status} announce="off" /></div>; }`,
    `${AI}function A({ text, status, count }) { useStreamAnnouncer(text, { status }); return <><p>{text}</p><p aria-live="polite">{count} results</p></>; }`,
    `${AI}function A({ text }) { return <div aria-live="off"><StreamingText text={text} /></div>; }`,
    "function A({ text }) { return <div aria-live=\"polite\">{text}</div>; }",
  ],
  invalid: [
    { code: `${AI}function A({ text, status }) { return <div aria-live="polite"><StreamingText text={text} status={status} /></div>; }`, errors: [{ messageId: 'component' }] },
    { code: `${AI}function A({ text, status }) { return <section role="log"><div><StreamingText text={text} status={status} /></div></section>; }`, errors: [{ messageId: 'component' }] },
    { code: `${AI}function A({ answer, status }) { const view = <p role="alert">{answer.text}</p>; useStreamAnnouncer(answer.text, { status }); return view; }`, errors: [{ message: 'answer is spoken by useStreamAnnouncer. Shown inside a live region it is read again, token by token: show it in an element without aria-live or a live role.' }] },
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
    assert.deepEqual(errors, ['hooklink/decimal-without-scale', 'hooklink/no-browser-only-in-ssr', 'hooklink/no-web-only-in-native', 'hooklink/state-switch-options', 'hooklink/sum-as-number']);
    assert.deepEqual(Object.keys(plugin.configs.strict.rules).sort(), all);
    assert.ok(Object.values(plugin.configs.strict.rules).every((level) => level === 'error'));
  });

  it('carries the version in package.json', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.equal(plugin.meta.version, pkg.version);
  });

  it('uses the same ids as the traps in the spec', () => {
    const ids = new Set();
    for (const file of ['react-hooklink', 'react-hooklink-data', 'react-hooklink-ui', 'react-hooklink-ai']) {
      const notes = JSON.parse(readFileSync(new URL(`../../spec/notes/${file}.json`, import.meta.url), 'utf8'));
      for (const note of Object.values(notes)) for (const trap of note.traps ?? []) ids.add(trap.id);
    }
    for (const rule of ['decimal-without-scale', 'inspector-in-production', 'sum-as-number', 'state-switch-options', 'stream-live-region']) assert.ok(ids.has(rule), rule);
  });
});

tester.run('missing-stylesheet without a spec', rules['missing-stylesheet'], {
  valid: [{ code: "import { DataTableProps } from '@koiwu/react-hooklink-ui/table';", settings: { hooklink: { specs: [] } } }],
  invalid: [{ code: "import { DataTable } from '@koiwu/react-hooklink-ui/table';", settings: { hooklink: { specs: [] } }, errors: 1 }],
});
