// The built command, as a client would meet it: it ships in the tarball, starts over stdio and lists its
// tools. Also that the versions written for the MCP registry match the package. Run `npm run build` first.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const json = (file) => JSON.parse(readFileSync(`${root}${file}`, 'utf8'));
const pkg = json('package.json');
const server = json('server.json');
assert.equal(pkg.mcpName, server.name, 'mcpName and server.json name');
assert.deepEqual([server.version, server.packages[0].version], [pkg.version, pkg.version], 'server.json versions');

const [pack] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8' }));
assert.ok(pack.files.some((file) => file.path === 'dist/mcp.js'), 'dist/mcp.js is not in the tarball');

const input = [
  { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
  { jsonrpc: '2.0', method: 'notifications/initialized' },
  { jsonrpc: '2.0', method: 'tools/call', params: null },
  { jsonrpc: '2.0', id: 2, method: 'tools/list' },
].map((message) => `${JSON.stringify(message)}\n`).join('');
const run = spawnSync(process.execPath, [`${root}dist/mcp.js`], { input, encoding: 'utf8', timeout: 10_000 });
assert.equal(run.status, 0, run.stderr);
const replies = run.stdout.trim().split('\n').map((line) => JSON.parse(line));
assert.equal(replies.length, 2);
assert.equal(replies[0].result.serverInfo.version, pkg.version);
assert.equal(replies[1].result.tools.length, 4);
console.log('hooklink-mcp ships, starts and lists 4 tools.');

// The MCP registry starts the server with `npx <package>`. With several commands in a package, npm runs the
// one named like the package, so install the tarball and start it that way.
const temp = mkdtempSync(join(tmpdir(), 'hooklink-ai-'));
try {
  // `npm publish` runs this script, and the npm started here would inherit its settings: with a dry run no
  // tarball is written and nothing is installed.
  const env = { ...process.env, npm_config_dry_run: 'false' };
  const npm = (args, options) => spawnSync('npm', args, { cwd: temp, env, encoding: 'utf8', timeout: 60_000, ...options });
  writeFileSync(join(temp, 'package.json'), '{"private":true}');
  const [{ filename }] = JSON.parse(execFileSync('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', temp], { cwd: root, env, encoding: 'utf8' }));
  const installed = npm(['install', '--offline', '--legacy-peer-deps', '--no-audit', '--no-fund', join(temp, filename)]);
  assert.equal(installed.status, 0, installed.stderr);
  const started = npm(['exec', '--offline', '--no', '--', pkg.name], { input });
  assert.equal(started.status, 0, started.stderr);
  assert.equal(JSON.parse(started.stdout.trim().split('\n')[0]).result.serverInfo.version, pkg.version);
  console.log(`npx ${pkg.name} starts the server.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}

assert.ok(pack.files.some((file) => file.path === 'dist/cli.js'), 'dist/cli.js is not in the tarball');
const found = spawnSync(process.execPath, [`${root}dist/cli.js`, 'docs', 'getting-started', '--root', `${root}..`], { encoding: 'utf8', timeout: 10_000 });
assert.equal(found.status, 0, found.stderr);
assert.equal(spawnSync(process.execPath, [`${root}dist/cli.js`], { encoding: 'utf8', timeout: 10_000 }).status, 2);
console.log('hooklink ships and reads the installed docs.');
