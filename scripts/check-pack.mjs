// Fails when a package's tarball would leave out AGENTS.md or its docs, so the docs that agents read always ship, or
// a tool's tarball would leave out a command, its README, changelog or licence.
// Runs `npm pack --dry-run`, which needs no build: it only lists what `files` in package.json takes in.
//
//   node scripts/check-pack.mjs
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIBRARIES, TOOLS } from './release-check.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

function markdown(dir, prefix = '') {
  const out = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...markdown(dir, rel));
    else if (entry.name.endsWith('.md')) out.push(rel);
  }
  return out;
}

const problems = [];
for (const dir of LIBRARIES) {
  const result = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts', '--workspace', dir], { cwd: ROOT, encoding: 'utf8' });
  if (result.status !== 0) {
    problems.push(`${dir}: npm pack failed\n${result.stderr}`);
    continue;
  }
  const [pack] = JSON.parse(result.stdout);
  const files = new Map(pack.files.map((f) => [f.path, f.size]));
  const wanted = ['AGENTS.md', 'README.md', ...markdown(join(ROOT, dir, 'docs')).map((f) => `docs/${f}`)];
  const missing = wanted.filter((f) => !files.has(f));
  if (!files.has('docs/index.md')) missing.push('docs/index.md');
  if (missing.length) problems.push(`${pack.name}: the tarball leaves out ${[...new Set(missing)].join(', ')}. Add "AGENTS.md" and "docs" to "files" in ${dir}/package.json.`);
  const docsBytes = [...files].filter(([path]) => path === 'AGENTS.md' || path.startsWith('docs/')).reduce((sum, [, size]) => sum + size, 0);
  console.log(`${pack.name}: AGENTS.md and ${wanted.length - 2} docs pages ship, ${(docsBytes / 1024).toFixed(0)} KB unpacked.`);
}
// The tools aren't workspaces, so each is packed from its own folder.
for (const dir of TOOLS) {
  const result = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: join(ROOT, dir), encoding: 'utf8', shell: process.platform === 'win32' });
  if (result.status !== 0) {
    problems.push(`${dir}: npm pack failed\n${result.stderr}`);
    continue;
  }
  const [pack] = JSON.parse(result.stdout);
  const files = new Set(pack.files.map((f) => f.path));
  const pkg = JSON.parse(readFileSync(join(ROOT, dir, 'package.json'), 'utf8'));
  const commands = Object.values(pkg.bin ?? {}).map((path) => path.replace(/^\.\//, ''));
  const missing = ['README.md', 'LICENSE', 'CHANGELOG.md', ...commands].filter((f) => !files.has(f));
  if (missing.length) problems.push(`${pack.name}: the tarball leaves out ${missing.join(', ')}.`);
  if (pkg.private || pkg.publishConfig?.access !== 'public') problems.push(`${pack.name}: it can't be published: remove "private" and set publishConfig.access to "public".`);
  console.log(`${pack.name}: ${files.size} files ship.`);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
