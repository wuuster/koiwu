// Runs the server's own nginx files in a real nginx, on this machine only, with a stand-in behind it.
// npm run test:scripts, or node --test hosted/nginx.check.mjs. It is skipped where there is no nginx.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const here = import.meta.dirname;
const nginx = ['/usr/sbin/nginx', '/usr/bin/nginx', '/opt/homebrew/bin/nginx'].find((path) => existsSync(path));
const listen = (server) => new Promise((done) => server.listen(0, '127.0.0.1', () => done(server.address().port)));

if (!nginx) test('nginx', { skip: 'nginx is not installed' }, () => {});
else {
  const dir = mkdtempSync(join(tmpdir(), 'hooklink-nginx-'));
  const logs = join(dir, 'logs');
  const temporary = join(dir, 'body');
  let running;
  let base;
  const got = [];
  const upstream = createServer(async (req, res) => {
    got.push(Buffer.concat(await req.toArray()).length);
    res.end('fine');
  });

  before(async () => {
    chmodSync(dir, 0o755);
    for (const one of [logs, temporary]) mkdirSync(one);
    const behind = await listen(upstream);
    const free = createServer();
    const port = await listen(free);
    await new Promise((done) => free.close(done));
    base = `http://127.0.0.1:${port}`;
    const ours = (name) => readFileSync(join(here, 'nginx', name), 'utf8')
      .replaceAll('/var/log/hooklink', logs)
      .replaceAll('/etc/nginx/snippets', dir)
      .replace(/listen 80;/, `listen 127.0.0.1:${port};`)
      .replace(/listen \[::\]:80;\n/, '')
      .replaceAll('http://127.0.0.1:4310', `http://127.0.0.1:${behind}`);
    writeFileSync(join(dir, 'hooklink-mcp.conf'), ours('hooklink-mcp.conf'));
    writeFileSync(join(dir, 'nginx.conf'), `${process.getuid?.() === 0 ? 'user root;' : ''}
      daemon off; worker_processes 1; pid ${dir}/pid; error_log ${logs}/other.log warn;
      events {}
      http {
        access_log ${logs}/other.log;
        client_body_temp_path ${temporary}; proxy_temp_path ${dir}/t1; fastcgi_temp_path ${dir}/t2; uwsgi_temp_path ${dir}/t3; scgi_temp_path ${dir}/t4;
        ${ours('hooklink-limits.conf')}
        ${ours('hooklink.org.http.conf')}
      }`);
    running = spawn(nginx, ['-c', join(dir, 'nginx.conf'), '-e', join(logs, 'start.log')], { stdio: 'inherit' });
    for (let i = 0; ; i++) {
      try {
        await fetch(base, { redirect: 'manual' });
        break;
      } catch (error) {
        if (i > 50) throw error;
        await new Promise((done) => setTimeout(done, 100));
      }
    }
  });
  after(() => {
    running?.kill();
    upstream.closeAllConnections();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const logged = () => readdirSync(logs).map((name) => readFileSync(join(logs, name), 'utf8')).join('');
  const send = (path, body, headers = {}) => fetch(base + path, { method: 'POST', body, headers });

  test('requests to /mcp leave no trace, whether they work, are too large or come too fast', async () => {
    // Large enough that nginx would by default write it to a file, and say so in its log.
    assert.equal((await send('/mcp?core=1.6.0', 'x'.repeat(60_000))).status, 200);
    assert.equal(got.at(-1), 60_000);
    assert.equal((await send('/mcp?core=1.6.0', 'x'.repeat(66_002))).status, 413);
    const many = await Promise.all(Array.from({ length: 60 }, () => send('/mcp?core=1.6.0', '{}')));
    assert.ok(many.some(({ status }) => status === 503));
    await new Promise((done) => setTimeout(done, 200));
    assert.doesNotMatch(logged(), /mcp|core=/);
  });

  test('any other visit is logged, in the files logrotate looks after', async () => {
    const response = await fetch(`${base}/useDebounce/`, { redirect: 'manual' });
    assert.equal(response.headers.get('location'), 'https://hooklink.github.io/useDebounce/');
    assert.match(readFileSync(join(logs, 'access.log'), 'utf8'), /127\.0\.0\.1 .*useDebounce/);
  });
}

test('logs are deleted within the 12 months the privacy policy promises', { skip: spawnSync('logrotate', ['--version']).error ? 'logrotate is not installed' : false }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'hooklink-logs-'));
  try {
    chmodSync(dir, 0o755);
    const day = (ago) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10).replaceAll('-', '');
    writeFileSync(join(dir, 'access.log'), '');
    for (const ago of [2, 359, 400]) {
      const file = join(dir, `access.log-${day(ago)}.gz`);
      writeFileSync(file, 'x');
      spawnSync('touch', ['-d', `${ago} days ago`, file]);
    }
    const { username } = { username: process.env.USER ?? 'root' };
    const conf = readFileSync(join(here, 'logrotate.conf'), 'utf8').replaceAll('/var/log/hooklink', dir).replace(/create .*/, `create 0640 ${username}`).replace(/postrotate[\s\S]*?endscript/, '');
    writeFileSync(join(dir, 'conf'), conf, { mode: 0o644 });
    const { status, stderr } = spawnSync('logrotate', ['--force', '--state', join(dir, 'state'), join(dir, 'conf')], { encoding: 'utf8' });
    assert.equal(status, 0, stderr);
    const left = readdirSync(dir).filter((name) => name.startsWith('access.log-'));
    assert.ok(left.includes(`access.log-${day(2)}.gz`) && left.includes(`access.log-${day(359)}.gz`), left.join());
    assert.ok(!left.includes(`access.log-${day(400)}.gz`), left.join());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
