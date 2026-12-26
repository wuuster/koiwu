import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toolRun } from './tools';

const root = mkdtempSync(join(tmpdir(), 'hooklink-tools-'));

describe('hooklink init and check', () => {
  it('leaves other commands alone', () => {
    for (const argv of [[], ['docs'], ['search', 'init'], ['constructor']]) expect(toolRun(argv, root)).toBeUndefined();
  });

  it('asks npx for a package the project does not have', () => {
    expect(toolRun(['init', '--dry-run'], root, '/n/node', 'linux')).toEqual({ file: 'npx', args: ['-p', '@koiwu/hooklink-init', 'hooklink-init', '--dry-run'] });
    expect(toolRun(['size', '--all'], root, '/n/node', 'linux')).toEqual({ file: 'npx', args: ['-p', '@koiwu/hooklink-check', 'hooklink-size', '--all'] });
    expect(toolRun(['check'], root, '/n/node', 'win32')).toEqual({ file: '/n/node', args: [join('/n', 'node_modules', 'npm', 'bin', 'npx-cli.js'), '-p', '@koiwu/hooklink-check', 'hooklink-check'] });
  });

  it("runs the project's own copy, found from a folder inside it", () => {
    const folder = join(root, 'node_modules', '@koiwu', 'hooklink-check');
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ bin: { 'hooklink-check': './src/cli.js' } }));
    mkdirSync(join(root, 'src'), { recursive: true });
    expect(toolRun(['check', '--strict'], join(root, 'src'), 'node')).toEqual({ file: 'node', args: [join(folder, 'src', 'cli.js'), '--strict'] });
  });
});
