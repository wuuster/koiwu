// @vitest-environment node
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkSnippet, STYLESHEETS } from './check';
import { readPackage, type Page } from './docs';
import { handle } from './server';
import { callTool, TOOLS } from './tools';

let project: string;
const put = (path: string, text: string) => {
  mkdirSync(dirname(join(project, path)), { recursive: true });
  writeFileSync(join(project, path), text);
};

beforeAll(() => {
  project = mkdtempSync(join(tmpdir(), 'hooklink-mcp-'));
  const core = 'node_modules/@koiwu/react-hooklink';
  put(`${core}/package.json`, '{"version":"9.9.9"}');
  put(`${core}/AGENTS.md`, '# Hooklink\n\nRules.\n');
  put(`${core}/docs/hooks/useDebounce.md`, '<!-- Generated from README.md -->\n\n# useDebounce\n\nDelays a value until it stops changing, for a search box.\n\n```tsx\nconst slow = useDebounce(text, 300);\n```\n');
  put(`${core}/docs/hooks/useToggle.md`, '# useToggle\n\nA boolean you can flip.\n');
  mkdirSync(join(project, 'apps/web'), { recursive: true });
});
afterAll(() => rmSync(project, { recursive: true, force: true }));

const text = (name: string, args: Record<string, unknown>, root = project) => callTool(root, name, args).text;

describe('the tools', () => {
  it('are five, with short descriptions', () => {
    expect(TOOLS.map((t) => t.name)).toEqual(['find_hook', 'get_page', 'get_signature', 'search_docs', 'check_snippet']);
    for (const t of TOOLS) expect(t.description.length).toBeLessThan(100);
  });

  it('tells clients what each tool is called and that it only reads', () => {
    for (const t of TOOLS) {
      expect(t.title).toMatch(/^[A-Z]/);
      expect(t.annotations).toEqual({ title: t.title, readOnlyHint: true, openWorldHint: false });
    }
  });

  const page = (path: string, text: string, more: Partial<Page> = {}): Page => ({ package: '@koiwu/x', version: '1.0.0', path, name: path.slice(path.lastIndexOf('/') + 1, -3), title: 'T', text, ...more });
  const api = page(
    'docs/api.md',
    [
      '# x API',
      '',
      'All components also take `className` and `classNames`.',
      '',
      '- Every [field] takes: `label: ReactNode; form?: Form`. A note.',
      '',
      '## @koiwu/x/fields',
      '',
      '```ts',
      '<MoneyField [field] currency?: Currency; …native attributes /> // Money.',
      'useThing(value: string) => UseThing // A thing.',
      '```',
      '',
      '## Types named above',
      '',
      '```ts',
      'Currency = { code: Code }',
      'Code = string',
      'Unrelated = { x: number }',
      'UseThing = { value: string }',
      '```',
      '',
    ].join('\n'),
  );
  const listed = page('docs/numbers.md', '<!-- Generated from README.md -->\n\n# Numbers\n\nMoney in fields.\n\nEvery prop and return value: [api.md](api.md).\n', {
    exports: [
      { name: 'MoneyField', docs: 'docs/numbers.md' },
      { name: 'MoneyFieldProps', signature: 'interface MoneyFieldProps extends Chrome {}' },
      { name: 'Rarely', signature: 'interface Rarely {\n    when: string;\n}' },
    ],
  });
  const call = (tool: string, key: string, value: string) => callTool(project, tool, { [key]: value }, () => [listed, api]);

  it('gives one signature with every prop, inherited ones too, and the types it names', () => {
    const signature = call('get_signature', 'name', 'moneyfield').text;
    expect(signature).toContain("import { MoneyField } from '@koiwu/x/fields';");
    expect(signature).toContain('<MoneyField label: ReactNode; form?: Form; currency?: Currency; …native attributes />');
    expect(signature).toContain('// also takes className and classNames');
    // the types it names come with it, and those they name, and nothing else does
    expect(signature).toContain('Currency = { code: Code }');
    expect(signature).toContain('Code = string');
    expect(signature).not.toContain('Unrelated');
    // a props type is answered by its component, which lists what it inherits
    expect(call('get_signature', 'name', 'MoneyFieldProps').text).toContain('label: ReactNode');
    // a type no line names still has its declaration
    expect(call('get_signature', 'name', 'Rarely').text).toContain('when: string;');
    // a hook and its return type differ by a capital
    expect(call('get_signature', 'name', 'useThing').text).toContain('useThing(value: string) => UseThing');
    expect(call('get_signature', 'name', 'UseThing').text).toContain('UseThing = { value: string }');
    expect(call('get_signature', 'name', 'Nothing')).toMatchObject({ isError: true, text: 'No signature for "Nothing". Try search_docs.' });
  });

  it('finds the page of an export that has no page of its own, and names near misses', () => {
    const found = call('get_page', 'name', 'MoneyField').text;
    expect(found).toContain('# Numbers');
    expect(found).toContain('Exact props and return values: get_signature');
    expect(call('get_page', 'name', 'Rarely').text).toContain('when: string;');
    expect(call('get_page', 'name', 'MoneyFeild')).toMatchObject({ isError: true, text: 'There is no page "MoneyFeild". Closest: MoneyField.' });
    expect(call('get_signature', 'name', 'MoneyFeild').text).toContain('Closest: MoneyField');
    expect(call('get_page', 'name', 'x'.repeat(5000)).text).toContain('Try find_hook or search_docs.');
  });

  it('keeps the generator comment, the pointer and api.md out of a search', () => {
    const found = call('search_docs', 'query', 'money').text;
    expect(found).toContain('docs/numbers.md:3: # Numbers');
    expect(found).not.toContain('Generated from');
    expect(found).not.toContain('api.md');
    expect(call('search_docs', 'query', 'prop return value').text).toContain('Nothing holds');
    expect(call('find_hook', 'job', 'money field').text).not.toContain('docs/api.md');
  });

  it('reads a release from before api.md: no signatures on its pages, their types from its list', () => {
    const old = page('docs/hooks/useForm.md', '# useForm\n\nForm state.\n\n## Signatures\n\n```ts\nfunction useForm(options: Options): Form\n```\n', {
      exports: [
        { name: 'useForm', signature: 'function useForm(options: Options): Form' },
        { name: 'Options', kind: 'type', signature: "interface Options {\n    /** The form's start. */\n    values: Values;\n}" },
        { name: 'Values', kind: 'type', signature: 'type Values = Record<string, unknown>;' },
      ],
    });
    const ask = (tool: string, key: string, value: string) => callTool(project, tool, { [key]: value }, () => [old]).text;
    expect(ask('get_signature', 'name', 'useForm')).toContain('values: Values;');
    expect(ask('get_signature', 'name', 'useForm')).toContain('type Values =');
    const read = ask('get_page', 'name', 'useForm');
    expect(read).not.toContain('## Signatures');
    expect(read).toContain('Exact props and return values: get_signature.');
    expect(ask('search_docs', 'query', 'options')).toContain('Nothing holds');
  });

  it('find_hook gives the best match with its line from api.md', () => {
    const found = callTool(project, 'find_hook', { job: 'money field' }, () => [page('docs/components/MoneyField.md', '# MoneyField\n\nMoney in a field.\n'), api]).text;
    expect(found).toContain('<MoneyField label: ReactNode; form?: Form; currency?: Currency; …native attributes /> // Money.');
  });

  it('answers from the built docs with what a component inherits', () => {
    const built = ['react-hooklink-ui', 'react-hooklink-data'].flatMap((name) => readPackage(join(__dirname, '../../..', name), name));
    const signature = (name: string) => callTool(project, 'get_signature', { name }, () => built).text;
    for (const prop of ['label: string', 'data: UseDataSource', 'state?: UseDataViewState', 'groupBy: string']) expect(signature('BarChart')).toContain(prop);
    for (const prop of ['label: ReactNode', 'form?: Form<T>', 'name?: string', 'clearLabel?: string']) expect(signature('SearchField')).toContain(prop);
    expect(signature('BarChartProps')).toContain('data: UseDataSource');
  });

  it('resolves exact exports before prose and round-trips qualified page names', () => {
    const pages = ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data', 'react-hooklink-ai']
      .flatMap((name) => readPackage(join(__dirname, '../../..', name), name));
    const ask = (tool: string, args: Record<string, string>) => callTool(project, tool, args, () => pages);
    for (const job of ['useForm', 'useDataViewState', 'useTextStream', 'DataTable', 'Field', 'Tooltip', 'FileDrop', 'CurrencyField']) {
      const answer = ask('find_hook', { job }).text;
      expect(answer.startsWith('## ' + job + ' (')).toBe(true);
      const path = answer.match(/\((@koiwu\/[^)]+\.md)\)/)?.[1];
      expect(path).toBeDefined();
      expect(ask('get_page', { name: path! }).isError).toBeUndefined();
    }
    const search = ask('search_docs', { query: 'DataTable' }).text;
    const hits = search.match(/^@koiwu\/[^:\n]+\.md:\d+/gm)!;
    expect(hits[0]).toContain('@koiwu/react-hooklink-ui/docs/table.md:');
    expect(new Set(hits.map((hit) => hit.split(':')[0])).size).toBe(hits.length);
    for (const name of hits) expect(ask('get_page', { name }).isError).toBeUndefined();
    for (const name of ['../package.json', '@koiwu/react-hooklink-ui/docs/../docs/table.md', '@koiwu/no/docs/table.md']) {
      expect(ask('get_page', { name }).isError).toBe(true);
    }
    expect(ask('find_hook', { job: 'useFormm' }).text).toContain('useForm');
    expect(ask('get_page', { name: 'UseDataViewState' }).text).toContain('UseDataViewState =');
    expect(ask('get_page', { name: 'useDataViewState' }).text).toContain('docs/queries.md');
    const table = ask('get_signature', { name: 'DataTable' }).text;
    expect(table).toContain('/forms.css');
    expect(table).toContain('/table.css');
    expect(table).not.toContain('BarChart');
  });

  it('preserves required render props, explicit undefined and generic bounds in shipped signatures', () => {
    const pages = ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-ai']
      .flatMap((name) => readPackage(join(__dirname, '../../..', name), name));
    const sig = (name: string) => callTool(project, 'get_signature', { name }, () => pages).text;
    expect(sig('Field')).toContain('children: (control: Control) => ReactNode');
    expect(sig('Tooltip')).toContain('children: (trigger: TooltipTrigger) => ReactNode');
    expect(sig('NumberField')).toContain('onValueChange?: (value: number | undefined) => void');
    expect(sig('NumberField')).toContain('label: ReactNode');
    expect(sig('DataTable')).toContain('validate?: (value: string, row: DataRow) => string | undefined');
    expect(sig('Sparkline')).not.toContain('classNames');
    expect(sig('usePrevious')).toContain('=> T | undefined');
    expect(sig('useForm')).toContain('Input extends object, Output = Input');
    expect(sig('useForm')).toContain('formError: string | undefined');
    expect(sig('useForm')).toContain('message: string | undefined');
    expect(sig('ToolCall')).toContain('T extends ToolCallData = ToolCallData');
    expect(sig('ToolCall')).not.toContain('classNames');
    expect(sig('useWatch').match(/^useWatch</gm)).toHaveLength(2);
  });

  it('find_hook answers from the installed version, also from a workspace folder', () => {
    const found = text('find_hook', { job: 'a debounced search box' }, join(project, 'apps/web'));
    expect(found).toContain('## useDebounce (@koiwu/react-hooklink@9.9.9');
    expect(found).toContain('useDebounce(text, 300)');
    expect(found).not.toContain('Generated from');
    expect(text('find_hook', { job: 'zzzz' })).toContain('Nothing matches');
  });

  it('get_page reads a page by name or path', () => {
    expect(text('get_page', { name: 'usedebounce' })).toContain('Delays a value');
    expect(text('get_page', { name: 'hooks/useToggle.md' })).toContain('flip');
    expect(text('get_page', { name: 'useTogle' })).toContain('Closest: useToggle.');
  });

  it('get_page finds every export of this package by its name', async () => {
    const own = join(project, 'ai');
    cpSync(fileURLToPath(new URL('../../docs', import.meta.url)), join(own, 'node_modules/@koiwu/react-hooklink-ai/docs'), { recursive: true });
    writeFileSync(join(own, 'node_modules/@koiwu/react-hooklink-ai/package.json'), '{"version":"0.1.0"}');
    const exports = Object.keys({ ...(await import('../index')), ...(await import('../data/index')) });
    expect(exports).toContain('ToolCall');
    for (const name of exports) expect(text('get_page', { name }, own), name).toContain('@koiwu/react-hooklink-ai@0.1.0 docs/');
  });

  it('search_docs ranks sections by how many of the words they hold, however the lines fall', () => {
    expect(text('search_docs', { query: 'boolean flip' })).toContain('docs/hooks/useToggle.md:3');
    expect(text('search_docs', { query: 'boolean zebra' })).toContain('No section holds every word');
    expect(text('search_docs', { query: 'quagga zebra' })).toContain('Nothing holds');
    const page = { package: '@koiwu/x', version: '1.0.0', path: 'docs/table.md', name: 'table', title: 'Table', text: '# Table\n\n## Sorting\n\nA header sorts.\nPages follow the order.\nLarge files are fine.\n\n## Other\n\nLarge print.\n' };
    const found = callTool(project, 'search_docs', { query: 'sorting large pages' }, () => [page]).text;
    expect(found.indexOf('docs/table.md:3')).toBe(found.indexOf('docs/table.md'));
    expect(found).toContain('Pages follow the order.');
    expect(found).not.toContain('Large print.');
    expect(text('search_docs', { query: ' ' })).toContain('Give a word');
  });

  it('says what is wrong with a bad call', () => {
    expect(callTool(project, 'nope', {})).toMatchObject({ isError: true });
    expect(callTool(project, 'get_page', {})).toMatchObject({ isError: true });
    expect(callTool(tmpdir(), 'search_docs', { query: 'x' }).text).toContain('No Hooklink package');
  });

  it('check_snippet agrees with the lint rules on the shared cases, rule by rule', async () => {
    for (const id of ['decimal-without-scale', 'inspector-in-production', 'sum-as-number', 'missing-stylesheet']) {
      const { reported, clean } = JSON.parse(readFileSync(join(__dirname, `../../../spec/cases/${id}.json`), 'utf8')) as { reported: string[]; clean: string[] };
      for (const code of reported) {
        const found = checkSnippet(code);
        expect(found, code).toHaveLength(1);
        expect(found[0], code).toContain(`(hooklink/${id}, `);
      }
      for (const code of clean) expect(checkSnippet(code), code).toEqual([]);
    }
    // Every finding names a lint rule, and says it is required where the rule is an error.
    const plugin = (await import(/* @vite-ignore */ pathToFileURL(join(__dirname, '../../../eslint-plugin-hooklink/src/index.js')).href)) as { default: { configs: { recommended: { rules: Record<string, string> } } } };
    const named = [...readFileSync(join(__dirname, 'check.ts'), 'utf8').matchAll(/\(hooklink\/([a-z-]+), (required|recommended)\)/g)];
    expect(named.length).toBe(4);
    for (const [, id, level] of named) expect(level, id).toBe(plugin.default.configs.recommended.rules[`hooklink/${id}`] === 'error' ? 'required' : 'recommended');
  });

  it('knows the same components as the specs, so a type or a hook never counts as one', () => {
    for (const [entry, , , components] of STYLESHEETS) {
      const folder = entry.split('/')[1]!;
      const spec = JSON.parse(readFileSync(join(__dirname, `../../../${folder}/docs/spec.json`), 'utf8')) as { exports: Array<{ name: string; kind: string; import: string }> };
      const inSpec = spec.exports.filter((e) => e.import === entry && e.kind === 'component').map((e) => e.name);
      expect(components.split(' ').sort(), entry).toEqual(inSpec.sort());
    }
  });

  it('check_snippet finds the known traps', () => {
    expect(text('check_snippet', { code: "useDataSource(f, { columns: { amount: 'decimal' } })" })).toContain('no scale');
    expect(checkSnippet("{ columns: { amount: { type: 'decimal' } } }")).toHaveLength(1);
    expect(checkSnippet("{ columns: { amount: { type: 'decimal', scale: 2 } } }")).toEqual([]);
    expect(checkSnippet("{ type: 'decimal', scale: 2 }")).toEqual([]);
    expect(checkSnippet("import { TextField } from '@koiwu/react-hooklink-ui/forms';")[0]).toContain('forms.css');
    expect(checkSnippet("import '@koiwu/react-hooklink-ui/table.css'; import { DataTable } from '@koiwu/react-hooklink-ui/table';")).toEqual([]);
    expect(checkSnippet('inspector.enable();')[0]).toContain('inspector');
    expect(checkSnippet('if (import.meta.env.DEV) inspector.enable();')).toEqual([]);
    for (const guard of ["process.env.NODE_ENV !== 'production'", 'process.env.NODE_ENV === "development"', '!import.meta.env.PROD', "'production' !== process.env.NODE_ENV"]) {
      expect(checkSnippet(`if (${guard}) inspector.enable();`), guard).toEqual([]);
    }
    expect(checkSnippet("if (process.env.NODE_ENV === 'production') return;\ninspector.enable();")).toEqual([]);
    for (const guard of ['process.env.NODE_ENV === "production"', "process.env.NODE_ENV !== 'development'", '!import.meta.env.DEV', 'import.meta.env.PROD', 'process.env.NODE_ENV']) {
      expect(checkSnippet(`if (${guard}) inspector.enable()`)[0], guard).toContain('inspector');
    }
    for (const code of [
      'if (import.meta.env.DEV) inspector.enable()',
      'if (import.meta.env.DEV)\n  inspector.enable()',
      'if (import.meta.env.DEV) {\n  console.log(1);\n  inspector.enable();\n}',
      'if (\n  import.meta.env.DEV\n) {\n  inspector.enable()\n}',
      'import.meta.env.DEV && inspector.enable()',
      'const isDev = import.meta.env.DEV\nif (isDev) inspector.enable()',
      "useEffect(() => {\n  if (process.env.NODE_ENV === 'production') {\n    return;\n  }\n  inspector.enable();\n}, []);",
    ]) {
      expect(checkSnippet(code), code).toEqual([]);
    }
    for (const code of [
      'if (import.meta.env.DEV) console.log(1);\ninspector.enable();',
      'if (import.meta.env.DEV) console.log(1)\ninspector.enable()',
      'if (import.meta.env.DEV) {\n  console.log(1);\n}\ninspector.enable();',
      'const isDev = import.meta.env.DEV;\ninspector.enable();',
      'if (import.meta.env.DEV) count++\ninspector.enable()',
      'if (import.meta.env.DEV) inspector.enable();\ninspector.enable();',
      "function a() {\n  if (process.env.NODE_ENV === 'production') return;\n}\ninspector.enable();",
    ]) {
      expect(checkSnippet(code)[0], code).toContain('inspector');
    }
    expect(checkSnippet("import { MessageList, fromAISDK } from '@koiwu/react-hooklink-ai';")[0]).toContain('react-hooklink-ai/styles.css');
    expect(checkSnippet("import '@koiwu/react-hooklink-ai/styles.css';\nimport { ToolCall } from '@koiwu/react-hooklink-ai';")).toEqual([]);
    expect(checkSnippet("import { useTextStream, type ToolCallData } from '@koiwu/react-hooklink-ai';")).toEqual([]);
    expect(checkSnippet('Number(row.sum)')[0]).toContain('rounds');
    expect(text('check_snippet', { code: 'const a = 1;' })).toContain('None of the known traps');
  });
});

interface Reply {
  result: { protocolVersion?: string; tools?: unknown[]; isError?: boolean; content: Array<{ text: string }> };
  error: { code: number };
}

describe('the protocol', () => {
  const send = (message: unknown) => handle(typeof message === 'string' ? message : JSON.stringify(message), project, '0.1.0') as Reply | null;

  it('initializes, echoing a version it knows', () => {
    expect(send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } })!.result.protocolVersion).toBe('2024-11-05');
    const other = send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '1999-01-01' } })!.result;
    expect(other).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'hooklink', version: '0.1.0' } });
  });

  it('lists and calls tools', () => {
    expect(send({ jsonrpc: '2.0', id: 2, method: 'tools/list' })!.result.tools).toHaveLength(5);
    const called = send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_page', arguments: { name: 'useToggle' } } })!;
    expect(called.result.content[0]!.text).toContain('flip');
    expect(send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'nope' } })!.result.isError).toBe(true);
    expect(send({ jsonrpc: '2.0', id: 5, method: 'ping' })!.result).toEqual({});
  });

  it('answers errors and ignores notifications', () => {
    expect(send({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull();
    expect(send('{')!.error.code).toBe(-32700);
    expect(send('[]')!.error.code).toBe(-32600);
    expect(send({ jsonrpc: '2.0', id: 6, method: 'resources/list' })!.error.code).toBe(-32601);
  });
});

describe('get_page for an export its shared guide never names', () => {
  const pages = [{ package: '@koiwu/react-hooklink-data', version: '1.0.0', name: 'queries', path: 'docs/queries.md', text: '# Queries\n\nOther things.', exports: [{ name: 'useGroups', kind: 'hook', docs: 'docs/queries.md', signature: 'useGroups() => void' }] }] as unknown as Page[];
  it('gives the guide and the signature', () => {
    const answer = callTool('.', 'get_page', { name: 'useGroups' }, () => pages).text;
    expect(answer).toContain('useGroups() => void');
    expect(answer).toContain('# Queries');
  });
});

describe('check_snippet and a single-hook path', () => {
  const pages = [{ package: '@koiwu/react-hooklink', version: '1.0.0', name: 'index', path: 'docs/index.md', text: '# x', entries: ['@koiwu/react-hooklink', '@koiwu/react-hooklink/useDebounce'], exports: [{ name: 'useDebounce', kind: 'hook', import: '@koiwu/react-hooklink' }, { name: 'useInterval', kind: 'hook', import: '@koiwu/react-hooklink' }, { name: 'HookOptions', kind: 'type', import: '@koiwu/react-hooklink' }] }] as unknown as Page[];
  const check = (code: string) => callTool('.', 'check_snippet', { code }, () => pages).text;
  it('refuses another hook from it and allows its own and the types', () => {
    expect(check("import { useInterval } from '@koiwu/react-hooklink/useDebounce';")).toContain("'useInterval' is not exported");
    expect(check("import { useDebounce, HookOptions } from '@koiwu/react-hooklink/useDebounce';")).toContain('None of the known traps');
  });
});
