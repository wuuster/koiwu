import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { EVALS, FIXTURE, tarballArm } from './common.mjs';

// No real agent, git, or network. Only the fake commands below can be found on PATH.
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'eval-runner-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const base = join(root, 'base-bundled');
  const node = (script, ...args) => spawnSync(process.execPath, [join(EVALS, script), ...args], {
    encoding: 'utf8',
    env: { PATH: root, HOOKLINK_EVAL_WORK: root },
  });
  const run = (...args) => node('run.mjs', ...(args.includes('--agent') ? [] : ['--agent', 'claude']), ...args);
  return { root, base, node, run };
}

test('planning needs no installation and rejects accidental paid batches', (t) => {
  const { root, run } = fixture(t);
  const out = join(root, 'results');
  const plan = (...args) => run('--arm', 'pointer', '--out', out, '--tasks', 'pick-01-search-url,pick-02-theme-storage', ...args);
  const preview = plan('--dry-run', '--repeats', '3', '--cost-per-run', '0.17');
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /6 runs.*No agent started[\s\S]*\$1\.02/);
  assert.match(plan('--dryrun').stderr, /Unknown option/);
  assert.match(plan('--dry-run', '--repeats', '1', '--repeats', '500').stderr, /--repeats is given twice/);
  assert.match(plan('--max-runs', '9').stderr, /10 runs exceeds/);
  assert.match(plan('--stop-after-usd', 'NaN').stderr, /positive number/);
  assert.match(plan('--concurrency', '0').stderr, /positive integer/);
  assert.match(plan('--repeats', '1.5').stderr, /positive integer/);
  assert.equal(existsSync(out), false);
});

test('a paid run is refused until it states a run or spend limit', (t) => {
  const { root, node, run } = fixture(t);
  const out = join(root, 'results');
  const start = (...args) => run('--arm', 'pointer', '--out', out, ...args);
  assert.match(start().stderr, /This plans 120 paid runs\. State a limit: --max-runs N or --stop-after-usd D\./);
  assert.match(start('--agent', 'codex').stderr, /This plans 120 paid runs\. State a limit: --max-runs N\. /);
  assert.match(start('--max-runs', '119').stderr, /120 runs exceeds/);
  // past the limit check: the next thing missing is the install
  for (const args of [['--max-runs', '120'], ['--stop-after-usd', '1'], ['--agent', 'reference']]) assert.match(start(...args).stderr, /is not prepared/);

  const reach = (...args) => node('reach.mjs', '--arm', 'installed', '--out', out, ...args);
  assert.match(reach('--agent', 'claude').stderr, /This plans 35 paid runs\. State a limit: --max-runs N\./);
  assert.match(reach('--agent', 'claude', '--dryrun').stderr, /State a limit/);
  assert.match(reach('--agent', 'claude', '--max-runs', '34').stderr, /35 runs exceeds/);
  assert.match(reach('--agent', 'claude', '--max-runs').stderr, /positive integer/);
  for (const args of [['--agent', 'claude', '--max-runs', '35'], ['--agent', 'fake-plain']]) assert.match(reach(...args).stderr, /is not prepared/);
  assert.equal(existsSync(out), false);
});

test('the queue stops at reported spend or unknown cost, draining any active jobs', (t) => {
  const { root, base, run } = fixture(t);
  cpSync(FIXTURE, base, { recursive: true });
  writeFileSync(join(base, 'arm.json'), JSON.stringify({ installed: [] }));
  const bin = join(base, 'node_modules/.bin');
  mkdirSync(bin, { recursive: true });
  assert.match(run('--arm', 'mcp-bundled', '--max-runs', '120', '--out', join(root, 'missing')).stderr, /Missing MCP server/);
  assert.match(run('--arm', 'pointer', '--max-runs', '120', '--out', join(root, 'missing')).stderr, /Missing grader executable/);
  symlinkSync('/bin/cp', join(root, 'cp'));
  const script = (path, body) => writeFileSync(path, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  for (const file of [join(root, 'git'), join(bin, 'tsc'), join(bin, 'vitest')]) script(file, 'exit 0');
  const batch = (name, workers) => run('--arm', 'pointer', '--tasks', 'pick-01-search-url', '--out', join(root, name),
    '--first-repeat', '3', '--repeats', '4', '--concurrency', workers, '--stop-after-usd', '0.20');
  const rows = (name) => readFileSync(join(root, name, 'results.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  script(join(root, 'claude'), `echo '{"type":"result","usage":{"input_tokens":12},"total_cost_usd":0.20}'`);
  const paid = batch('paid', '2');
  assert.equal(paid.status, 1, paid.stderr);
  assert.match(paid.stderr, /2 runs left unstarted/);
  assert.deepEqual(rows('paid').map((r) => r.repeat).sort(), [3, 4]);
  for (const r of rows('paid')) {
    assert.equal(r.costUsd, 0.2);
    assert.ok(r.totalMs >= r.setupMs + r.gradeMs + r.cleanupMs);
  }
  assert.match(batch('paid', '1').stderr, /Results already exist/);
  script(join(root, 'claude'), `echo '{"type":"result","usage":{"input_tokens":12}}'`);
  assert.match(batch('unknown', '1').stderr, /did not report a valid cost/);
  assert.equal(rows('unknown').length, 1);
  assert.equal(rows('unknown')[0].costUsd, null);

  // an agent that leaves nothing to grade: the run fails, and its cost is not lost
  script(join(root, 'claude'), `/bin/rm -rf src\necho '{"type":"result","usage":{"input_tokens":12},"total_cost_usd":0.30}'`);
  const broken = run('--arm', 'pointer', '--tasks', 'pick-01-search-url', '--repeats', '1', '--max-runs', '1', '--out', join(root, 'broken'));
  assert.equal(broken.status, 0, broken.stderr);
  assert.equal(rows('broken')[0].pass, false);
  assert.equal(rows('broken')[0].costUsd, 0.3);
  assert.match(rows('broken')[0].failure, /ENOENT/);

  const server = join(base, 'node_modules/@koiwu/react-hooklink-ai/dist/mcp.js');
  mkdirSync(join(server, '..'), { recursive: true });
  writeFileSync(server, '');
  script(join(root, 'claude'), `echo "$@"`);
  assert.equal(tarballArm('mcp-bundled'), 'bundled');
  const mcp = run('--arm', 'mcp-bundled', '--tasks', 'pick-01-search-url', '--repeats', '1', '--max-runs', '1', '--out', join(root, 'mcp'));
  assert.equal(mcp.status, 0, mcp.stderr);
  const [record] = rows('mcp');
  assert.equal(record.mcpCalls, 0);
  assert.ok(readFileSync(join(root, 'mcp/logs', record.id + '.log'), 'utf8').includes(server));
});
