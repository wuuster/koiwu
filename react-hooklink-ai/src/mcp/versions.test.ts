// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMcpServer } from './http';
import { heldVersions, pickVersion, versionedLoader, wantedFrom } from './versions';

describe('picking the version to answer from', () => {
  const held = ['1.3.0', '1.5.0', '1.6.0', '2.0.0'];
  it('answers from the version asked for, or the newest when none is asked', () => {
    expect(pickVersion(held, '1.5.0')).toEqual({ version: '1.5.0' });
    expect(pickVersion(held, '^1.5.0')).toEqual({ version: '1.5.0' });
    expect(pickVersion(held, undefined)).toEqual({ version: '2.0.0' });
  });
  it('falls back within the release line, earlier first, and says so', () => {
    expect(pickVersion(held, '1.5.2')).toMatchObject({ version: '1.5.0', note: expect.stringContaining('closest earlier version') });
    expect(pickVersion(held, '1.2.0')).toMatchObject({ version: '1.3.0', note: expect.stringContaining('closest later version') });
    expect(pickVersion(held, '3.1.0')).toMatchObject({ version: '2.0.0', note: expect.stringContaining('any 3.x version') });
    expect(pickVersion(held, 'latest')).toMatchObject({ version: '2.0.0', note: expect.stringContaining('is not a version') });
  });
  it('keeps 0.x minors apart, since each can break', () => {
    expect(pickVersion(['0.2.0', '0.3.0'], '0.2.5')).toEqual({ version: '0.2.0', note: expect.any(String) });
    expect(pickVersion(['0.3.0'], '0.2.0')).toMatchObject({ version: '0.3.0', note: expect.stringContaining('any 0.2 version') });
  });
  it('reads the short names from the address', () => {
    const wanted = wantedFrom(new URLSearchParams('core=1.5.0&ui=0.3.0&react-hooklink-data=0.2.0&other=1'));
    expect([...wanted]).toEqual([
      ['react-hooklink', '1.5.0'],
      ['react-hooklink-ui', '0.3.0'],
      ['react-hooklink-data', '0.2.0'],
    ]);
  });
});

describe('the hosted server with several versions', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hooklink-versions-'));
  const put = (version: string, body: string) => {
    const folder = join(dir, 'react-hooklink', version);
    mkdirSync(join(folder, 'docs', 'hooks'), { recursive: true });
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ version }));
    writeFileSync(join(folder, 'docs', 'hooks', 'useDebounce.md'), `# useDebounce\n\n${body}\n`);
  };
  const server = createMcpServer(dir, '9.9.9', versionedLoader(dir));
  let base = '';
  beforeAll(async () => {
    put('1.3.0', 'Delays a value (1.3).');
    put('1.5.0', 'Delays a value (1.5).');
    mkdirSync(join(dir, 'react-hooklink', 'notes'));
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
  });
  afterAll(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const page = async (query: string) => {
    const res = await fetch(`${base}${query}`, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_page', arguments: { name: 'useDebounce' } } }) });
    const { result } = (await res.json()) as { result: { content: { text: string }[] } };
    return result.content.map((c) => c.text);
  };

  it('holds only folders named as versions', () => {
    expect(heldVersions(dir).get('react-hooklink')?.sort()).toEqual(['1.3.0', '1.5.0']);
  });
  it('answers from the version in the address, with no note when it has it', async () => {
    const [text, ...rest] = await page('?core=1.3.0');
    expect(rest).toEqual([]);
    expect(text).toContain('@koiwu/react-hooklink@1.3.0');
    expect(text).toContain('(1.3)');
    expect((await page(''))[0]).toContain('(1.5)');
  });
  it('opens with a note when it answers from another version', async () => {
    const [note, text] = await page('?core=1.4.2');
    expect(note).toMatch(/^Docs versions: @koiwu\/react-hooklink: this server has no docs for 1\.4\.2, so 1\.3\.0/);
    expect(text).toContain('(1.3)');
  });
  it('never reads outside its folders, whatever the address says', async () => {
    const [note, text] = await page('?core=../../../etc/passwd');
    expect(note).toContain('is not a version');
    expect(text).toContain('(1.5)');
  });
  it('leaves other methods as they are', async () => {
    const res = await fetch(`${base}?core=1.4.0`, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) });
    expect(await res.json()).toEqual({ jsonrpc: '2.0', id: 1, result: {} });
  });
});
