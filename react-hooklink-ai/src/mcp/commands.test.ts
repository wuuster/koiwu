// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { command } from './commands';
import { createMcpServer, LIMIT } from './http';

const root = mkdtempSync(join(tmpdir(), 'hooklink-cli-'));
const empty = mkdtempSync(join(tmpdir(), 'hooklink-none-'));
const server = createMcpServer(root, '9.9.9');
let url = '';

beforeAll(async () => {
  const dir = join(root, 'node_modules', '@koiwu', 'react-hooklink');
  mkdirSync(join(dir, 'docs', 'hooks'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '1.3.0' }));
  writeFileSync(join(dir, 'docs', 'hooks', 'useDebounce.md'), '# useDebounce\n\nDelays a value while it changes.\n');
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
  for (const dir of [root, empty]) rmSync(dir, { recursive: true, force: true });
});

describe('hooklink command', () => {
  it('lists pages, prints one and searches', () => {
    expect(command(['docs'], root)).toEqual({ code: 0, out: 'useDebounce\t@koiwu/react-hooklink@1.3.0\tuseDebounce' });
    expect(command(['docs', 'useDebounce'], root).out).toContain('Delays a value');
    expect(command(['search', 'delays', 'value', '--root', root], empty)).toMatchObject({ code: 0 });
  });

  it('says with the exit code when nothing is found or the call is wrong', () => {
    expect(command(['docs', 'useNothing'], root).code).toBe(1);
    expect(command(['search', 'zebra'], root).code).toBe(1);
    expect(command(['docs'], empty).code).toBe(1);
    expect(command(['search', 'x'], empty).code).toBe(1);
    for (const argv of [[], ['search'], ['docs', 'a', 'b'], ['build'], ['docs', '--root']]) expect(command(argv, root).code).toBe(2);
    expect(command(['--help'], root).code).toBe(0);
  });
});

describe('Streamable HTTP', () => {
  const post = (body: string, path = '/mcp') => fetch(url + path, { method: 'POST', body, headers: { 'content-type': 'application/json' } });
  const message = (method: string, params?: object) => JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });

  it('answers a request with JSON and a notification with 202', async () => {
    const start = await post(message('initialize', { protocolVersion: '2025-06-18' }));
    expect(start.status).toBe(200);
    expect(await start.json()).toMatchObject({ result: { serverInfo: { version: '9.9.9' } } });
    const page = await post(message('tools/call', { name: 'get_page', arguments: { name: 'useDebounce' } }));
    expect(JSON.stringify(await page.json())).toContain('Delays a value');
    expect((await post(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }))).status).toBe(202);
  });

  it('refuses other paths, methods and long bodies', async () => {
    expect((await post('{}', '/')).status).toBe(404);
    expect((await fetch(`${url}/mcp`)).status).toBe(405);
    expect((await fetch(`${url}/mcp`, { method: 'OPTIONS' })).status).toBe(204);
    expect((await post('x'.repeat(LIMIT + 1))).status).toBe(413);
    expect((await post('not json')).status).toBe(200);
  });
});
