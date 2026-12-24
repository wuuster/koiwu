// Compares each package's docs/spec.json with the one at an earlier commit, so the stability promise (STABILITY.md)
// can be checked on every pull request.
//
//   node scripts/spec-diff.mjs origin/master      compare with master
//   node scripts/spec-diff.mjs v1.5.0 --json      the same, as JSON
//
// It fails (exit 1) when a stable export or a public import path is gone, or a stable export became experimental,
// unless the package's major version went up (0.x: its minor), or the spec's `removed` list gives the reason it had
// to go early (from `$removed` in spec/notes/<package>.json). It lists, without failing, every export whose
// signature changed, since a changed signature can be compatible (a new optional option) or not, and that takes a
// person to judge. A package with no spec at the earlier commit is skipped.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PACKAGES } from './spec.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Whether going from `before` to `after` is a release that may break things: a major, or a 0.x minor. */
export function mayBreak(before, after) {
  const [a, b] = [before, after].map((v) => String(v).split('.').map(Number));
  if (a[0] === 0 && b[0] === 0) return b[1] > a[1];
  return b[0] > a[0];
}

const key = (e) => `${e.import} ${e.name}`;

/** What changed between two specs of one package. */
export function diff(before, after) {
  const was = new Map(before.exports.map((e) => [key(e), e]));
  const now = new Map(after.exports.map((e) => [key(e), e]));
  const breaking = [];
  const changed = [];
  const added = [];
  // Removed early because it had to be, such as for a security fix, with the reason in the spec and the changelog.
  const early = new Map((after.removed ?? []).map((r) => [`${r.import} ${r.name}`, r]));
  const removedEarly = [];
  for (const [id, old] of was) {
    const next = now.get(id);
    if (!next) {
      const documented = early.get(id);
      if (documented) removedEarly.push(`${old.name} from ${old.import}: ${documented.reason}`);
      // An experimental export may go in any release; a stable or deprecated one only in a major.
      else if (old.status !== 'experimental') breaking.push(`${old.name} is gone from ${old.import}${old.status === 'stable' ? ' without being deprecated first' : ''}`);
      continue;
    }
    if (old.status === 'stable' && next.status === 'experimental') breaking.push(`${old.name} from ${old.import} went from stable to experimental`);
    if (old.signature !== next.signature) changed.push(`${old.name} from ${old.import}`);
  }
  for (const [id, e] of now) if (!was.has(id)) added.push(`${e.name} from ${e.import}`);
  const entriesNow = new Set(after.entries ?? []);
  for (const entry of before.entries ?? []) if (!entriesNow.has(entry)) breaking.push(`the import path ${entry} is gone`);
  const allowed = mayBreak(before.version, after.version);
  return { package: after.package, from: before.version, to: after.version, allowed, breaking, removedEarly, changed, added };
}

function specAt(ref, dir) {
  try {
    return JSON.parse(execFileSync('git', ['show', `${ref}:${dir}/docs/spec.json`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch {
    return undefined;
  }
}

function main() {
  const args = process.argv.slice(2);
  const ref = args.find((a) => !a.startsWith('--'));
  if (!ref) {
    console.error('Usage: node scripts/spec-diff.mjs <git ref> [--json]');
    process.exit(2);
  }
  const results = [];
  for (const dir of PACKAGES) {
    const before = specAt(ref, dir);
    if (!before) {
      results.push({ package: dir, skipped: `no docs/spec.json at ${ref}` });
      continue;
    }
    results.push(diff(before, JSON.parse(readFileSync(join(ROOT, dir, 'docs', 'spec.json'), 'utf8'))));
  }
  const failed = results.filter((r) => r.breaking?.length && !r.allowed);
  if (args.includes('--json')) console.log(JSON.stringify(results, null, 2));
  else {
    for (const r of results) {
      if (r.skipped) {
        console.log(`${r.package}: skipped, ${r.skipped}.`);
        continue;
      }
      const head = `${r.package} ${r.from} to ${r.to}:`;
      if (!r.breaking.length && !r.removedEarly.length && !r.changed.length && !r.added.length) console.log(`${head} no change to its exports.`);
      else console.log(head);
      for (const b of r.breaking) console.log(`  ${r.allowed ? 'removed (allowed in this release)' : 'BREAKING'}: ${b}`);
      for (const e of r.removedEarly) console.log(`  removed early, with a reason: ${e}`);
      for (const c of r.changed) console.log(`  signature changed, check it is compatible: ${c}`);
      if (r.added.length) console.log(`  added: ${r.added.length} export${r.added.length === 1 ? '' : 's'}`);
    }
    if (failed.length) console.log('\nThe stability promise allows these only in a major release (in 0.x, a minor). Deprecate first: see STABILITY.md.');
  }
  process.exitCode = failed.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
