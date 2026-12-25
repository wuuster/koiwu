// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkSnippet } from './check';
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
  it('are four, with short descriptions', () => {
    expect(TOOLS.map((t) => t.name)).toEqual(['find_hook', 'get_page', 'search_docs', 'check_snippet']);
    for (const t of TOOLS) expect(t.description.length).toBeLessThan(100);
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
    expect(text('get_page', { name: 'nope' })).toContain('useToggle');
  });

  it('search_docs returns the lines holding every word', () => {
    expect(text('search_docs', { query: 'boolean flip' })).toContain('docs/hooks/useToggle.md:3');
    expect(text('search_docs', { query: 'boolean zebra' })).toContain('No line');
    expect(text('search_docs', { query: ' ' })).toContain('Give a word');
  });

  it('says what is wrong with a bad call', () => {
    expect(callTool(project, 'nope', {})).toMatchObject({ isError: true });
    expect(callTool(project, 'get_page', {})).toMatchObject({ isError: true });
    expect(callTool(tmpdir(), 'search_docs', { query: 'x' }).text).toContain('No Hooklink package');
  });

  it('check_snippet finds the known traps', () => {
    expect(text('check_snippet', { code: "useDataSource(f, { columns: { amount: 'decimal' } })" })).toContain('no scale');
    expect(checkSnippet("{ columns: { amount: { type: 'decimal' } } }")).toHaveLength(1);
    expect(checkSnippet("{ columns: { amount: { type: 'decimal', scale: 2 } } }")).toEqual([]);
    expect(checkSnippet("{ type: 'decimal', scale: 2 }")).toEqual([]);
    const cases = JSON.parse(readFileSync(join(__dirname, '../../../spec/cases/decimal-scale.json'), 'utf8')) as { reported: string[]; clean: string[] };
    for (const code of cases.reported) expect(checkSnippet(code), code).toHaveLength(1);
    for (const code of cases.clean) expect(checkSnippet(code), code).toEqual([]);
    expect(checkSnippet("import { TextField } from '@koiwu/react-hooklink-ui/forms';")[0]).toContain('forms.css');
    expect(checkSnippet("import '@koiwu/react-hooklink-ui/table.css'; import { DataTable } from '@koiwu/react-hooklink-ui/table';")).toEqual([]);
    expect(checkSnippet('inspector.enable();')[0]).toContain('inspector');
    expect(checkSnippet('if (import.meta.env.DEV) inspector.enable();')).toEqual([]);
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
    expect(send({ jsonrpc: '2.0', id: 2, method: 'tools/list' })!.result.tools).toHaveLength(4);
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
