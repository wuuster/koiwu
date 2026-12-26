// @vitest-environment node
// Requests a public server gets: broken, oversized and built to be slow.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkSnippet } from './check';
import { createMcpServer, LIMIT } from './http';
import { handle } from './server';

const root = mkdtempSync(join(tmpdir(), 'hooklink-hostile-'));
const dir = join(root, 'node_modules', '@koiwu', 'react-hooklink');
const server = createMcpServer(root, '9.9.9');
let url = '';

beforeAll(async () => {
  mkdirSync(join(dir, 'docs'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{"version":"1.0.0"}');
  writeFileSync(join(dir, 'docs', 'recipes.md'), '# Recipes\n\nDebounce a search.\n');
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
});
afterAll(() => {
  server.close();
  rmSync(root, { recursive: true, force: true });
});

const post = async (body: string) => {
  const res = await fetch(url, { method: 'POST', body });
  return { status: res.status, body: await res.text() };
};
const rpc = (method: string, params: unknown) => JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });

const BROKEN = [
  '', '{', 'null', '0', '"x"', '[]', '[{"jsonrpc":"2.0","id":1,"method":"ping"}]', '{}', '{"id":1}',
  rpc('initialize', null), rpc('tools/call', null), rpc('tools/call', 'x'), rpc('tools/call', { name: null }),
  rpc('tools/call', { name: { toString: 1 } }), rpc('tools/call', { name: 'get_page', arguments: null }),
  rpc('tools/call', { name: 'get_page', arguments: { name: { toString: 1 } } }),
  rpc('tools/call', { name: 'get_page', arguments: { name: '../../../../etc/passwd' } }),
  rpc('constructor', {}), rpc('__proto__', {}), '['.repeat(30_000),
];

// Linear work on 64 KB takes about 60 ms on a laptop and up to 360 ms on a CI runner; a quadratic pass takes seconds.
const QUICK = 1000;

describe('broken requests', () => {
  it('get an answer and never throw, so the local server stays up', () => {
    for (const line of BROKEN) expect(() => handle(line, root, '1'), line.slice(0, 80)).not.toThrow();
  });

  it('never get a server error over HTTP', async () => {
    for (const line of BROKEN) {
      const reply = await post(line);
      expect(reply.status, line.slice(0, 80)).toBeLessThan(500);
      expect(reply.body).not.toContain('root:');
    }
    expect((await post(rpc('ping', {}))).status).toBe(200);
  });

  it('accept a client’s own reply without answering it', () => {
    expect(handle('{"jsonrpc":"2.0","id":7,"result":{}}', root, '1')).toBeNull();
    expect(handle('{"jsonrpc":"2.0","id":7,"error":{"code":1,"message":"no"}}', root, '1')).toBeNull();
  });

});

describe('input built to be slow', () => {
  const fill = (piece: string) => piece.repeat(Math.ceil(LIMIT / piece.length)).slice(0, LIMIT - 500);
  it.each(['columns:{', 'columns:{a ', 'Number(', 'Number(sum ', '{type:"decimal" ', '{', 'type', 'inspector.enable(', 'columns: { a: ', 'import{', 'import { ', 'NODE_ENV ', '!', 'NODE_ENV==="production")', '/[', "'", '`${', '<a>', '</a>', '/*', 'a ?? ', "{ type: 'decimal' },", '- ', 'const a = b\n', 'x.', 'Math.max('])('checks 64 KB of %j quickly', (piece) => {
    const code = fill(piece);
    const start = performance.now();
    checkSnippet(code);
    expect(performance.now() - start).toBeLessThan(QUICK);
  });

  // With a call to the inspector at the end, so that the whole of the code is read for its guard.
  it.each(['(', '(\n', 'if (a)\n', '&&\n', '\n', '{', 'if (import.meta.env.DEV) {', 'const a=', 'const a = import.meta.env.DEV\n', 'x ', 'if (import.meta.env.DEV) x = 1, inspector.enable(), ', 'if (a) {} else ', '{const a=b;', '{const a=b;if(x){'])('looks for a guard in 64 KB of %j quickly', (piece) => {
    const code = `${piece.repeat(Math.ceil(65_536 / piece.length))}\ninspector.enable()`;
    const start = performance.now();
    checkSnippet(code);
    expect(performance.now() - start).toBeLessThan(QUICK);
  });

  it('reads deeply nested code and much-used names quickly', () => {
    for (const code of [`${'('.repeat(30_000)}Number(stats.sum)`, `${'{a:'.repeat(20_000)}{type:'decimal'}`, `const c = { type: 'decimal' }\n${'use(c)\n'.repeat(9000)}`]) {
      const start = performance.now();
      checkSnippet(code);
      expect(performance.now() - start, code.slice(0, 40)).toBeLessThan(QUICK);
    }
  });

  it('reads half-written code without failing', () => {
    for (const code of ['inspector.enable()\nif\n', 'if )\ninspector.enable()', 'const\ninspector.enable()', '} else {\ninspector.enable()', '`${\ninspector.enable()', '<a\ninspector.enable()']) {
      expect(() => checkSnippet(code), code).not.toThrow();
    }
  });

  it.each(['find_hook', 'search_docs', 'get_page'])('answers a huge %s quickly', async (name) => {
    const key = { find_hook: 'job', search_docs: 'query', get_page: 'name' }[name]!;
    const start = performance.now();
    expect((await post(rpc('tools/call', { name, arguments: { [key]: fill('search ') } }))).status).toBe(200);
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('refuses a body over the limit and carries on', async () => {
    expect((await post('x'.repeat(LIMIT + 1))).status).toBe(413);
    expect((await post(rpc('ping', {}))).status).toBe(200);
  });
});

describe('hosted docs', () => {
  it('are read once, so later requests do not touch the disk', async () => {
    const search = rpc('tools/call', { name: 'search_docs', arguments: { query: 'debounce' } });
    expect((await post(search)).body).toContain('Debounce a search');
    rmSync(join(dir, 'docs'), { recursive: true });
    expect((await post(search)).body).toContain('Debounce a search');
  });
});
