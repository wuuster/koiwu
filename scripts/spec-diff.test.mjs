import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { diff, mayBreak, specAt } from './spec-diff.mjs';

const spec = (version, exports, entries = ['@koiwu/react-hooklink']) => ({ specVersion: 1, package: '@koiwu/react-hooklink', version, entries, exports });
const e = (name, status = 'stable', signature = 'x') => ({ name, kind: 'hook', import: '@koiwu/react-hooklink', status, signature });

test('which releases may break things', () => {
  assert.equal(mayBreak('1.5.0', '1.6.0'), false);
  assert.equal(mayBreak('1.9.3', '2.0.0'), true);
  assert.equal(mayBreak('0.2.1', '0.2.2'), false);
  assert.equal(mayBreak('0.2.1', '0.3.0'), true);
});

test('a removed stable or deprecated export, a stable one made experimental and a removed path are breaking', () => {
  const before = spec('1.5.0', [e('useA'), e('useB', 'deprecated'), e('useC', 'experimental'), e('useD')], ['@koiwu/react-hooklink', '@koiwu/react-hooklink/useA']);
  const after = spec('1.6.0', [e('useD', 'experimental')]);
  const result = diff(before, after);
  assert.equal(result.allowed, false);
  assert.deepEqual(result.breaking, [
    'useA is gone from @koiwu/react-hooklink without being deprecated first',
    'useB is gone from @koiwu/react-hooklink',
    'useD from @koiwu/react-hooklink went from stable to experimental',
    'the import path @koiwu/react-hooklink/useA is gone',
  ]);
  assert.equal(diff(before, { ...after, version: '2.0.0' }).allowed, true);
});

test('a changed signature is listed for a person to judge, and additions are counted', () => {
  const result = diff(spec('1.5.0', [e('useA', 'stable', 'function useA(): void')]), spec('1.6.0', [e('useA', 'stable', 'function useA(options?: O): void'), e('useB')]));
  assert.deepEqual(result.breaking, []);
  assert.deepEqual(result.changed, ['useA from @koiwu/react-hooklink']);
  assert.deepEqual(result.added, ['useB from @koiwu/react-hooklink']);
});

test('a comment or a bundler’s alias number is not a change of signature', () => {
  const before = spec('1.5.0', [e('useA', 'stable', 'interface R {\n  /** Old words. */\n  key: (event: KeyboardEvent$1) => void;\n}')]);
  const after = spec('1.6.0', [e('useA', 'stable', 'interface R {\n  key: (event: KeyboardEvent) => void; // new\n}')]);
  assert.deepEqual(diff(before, after).changed, []);
});

test('an export removed early with a reason in the spec is allowed, and listed', () => {
  const before = spec('1.6.0', [e('useA'), e('useB')]);
  const after = { ...spec('1.7.0', [e('useB')]), removed: [{ name: 'useA', import: '@koiwu/react-hooklink', version: '1.7.0', reason: 'It could leak a token, and no safe fix kept its behaviour.' }] };
  const result = diff(before, after);
  assert.deepEqual(result.breaking, []);
  assert.deepEqual(result.removedEarly, ['useA from @koiwu/react-hooklink: It could leak a token, and no safe fix kept its behaviour.']);
});

test('a commit without a spec has none, and a mistyped ref or an unreadable spec is an error', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'hooklink-spec-diff-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  const commit = (spec) => {
    mkdirSync(join(repo, 'pkg', 'docs'), { recursive: true });
    writeFileSync(join(repo, 'pkg', spec === undefined ? 'readme.md' : 'docs/spec.json'), spec ?? 'no spec yet');
    git('add', '.');
    git('commit', '-qm', 'x');
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q');
  const without = commit(undefined);
  const good = commit('{"version":"1.0.0"}');
  const broken = commit('{ not json');
  assert.equal(specAt(without, 'pkg', repo), undefined);
  assert.deepEqual(specAt(good, 'pkg', repo), { version: '1.0.0' });
  assert.throws(() => specAt(broken, 'pkg', repo), /pkg\/docs\/spec\.json at .* can't be read/);
  assert.throws(() => specAt('nonexistent-ref-xyz', 'pkg', repo), /no commit named nonexistent-ref-xyz/);
});

test('the command fails on a ref that does not exist, instead of comparing with the baseline', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('./spec-diff.mjs', import.meta.url)), 'nonexistent-ref-xyz'], { encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /no commit named nonexistent-ref-xyz/);
  assert.equal(run.stdout, '');
});
