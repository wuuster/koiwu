// Builds the packages for one arm, packs them, and installs them into a copy of the fixture app.
// Every run of that arm then starts from a copy of this install, so agents never need the network.
//
//   node evals/prepare.mjs --arm baseline --ref <git ref>        packages built from a commit (1.2.1, before the docs)
//   node evals/prepare.mjs --arm baseline --npm 1.2.0,0.1.0,0.1.1  core, ui and data as published on npm
//   node evals/prepare.mjs --arm bundled                          packages built from this checkout
//
// A fourth --npm version adds the AI package, which the releases before 1.5 do not have.
//
// Pointer, focused and mcp-bundled use the bundled install. The historical mcp arm uses baseline.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURE, REPO, WORK, parseArgs, sh } from './lib/common.mjs';

const PACKAGES = [
  { dir: 'react-hooklink', name: '@koiwu/react-hooklink', placeholder: '__CORE__' },
  { dir: 'react-hooklink-ui', name: '@koiwu/react-hooklink-ui', placeholder: '__UI__' },
  { dir: 'react-hooklink-data', name: '@koiwu/react-hooklink-data', placeholder: '__DATA__' },
  { dir: 'react-hooklink-ai', name: '@koiwu/react-hooklink-ai', placeholder: '__AI__', optional: true },
];

const args = parseArgs(process.argv.slice(2));
const arm = args.arm;
if (!['baseline', 'bundled'].includes(arm)) {
  console.error('Give --arm baseline (with --ref or --npm) or --arm bundled. The pointer arm uses the bundled install.');
  process.exit(2);
}

const tarballs = join(WORK, 'tarballs', arm);
rmSync(tarballs, { recursive: true, force: true });
mkdirSync(tarballs, { recursive: true });

let source;
let packages = PACKAGES;
if (args.npm) {
  const versions = String(args.npm).split(',');
  if (versions.length < 3 || versions.length > 4) throw new Error('--npm takes core,ui,data and, from 1.5, ai');
  packages = PACKAGES.slice(0, versions.length);
  packages.forEach((pkg, i) => sh('npm', ['pack', `${pkg.name}@${versions[i]}`, '--pack-destination', tarballs], { stdio: 'inherit' }));
  source = { npm: Object.fromEntries(packages.map((pkg, i) => [pkg.name, versions[i]])) };
} else {
  let root = REPO;
  if (args.ref) {
    root = join(WORK, `src-${arm}`);
    if (existsSync(root)) sh('git', ['-C', REPO, 'worktree', 'remove', '--force', root], { check: false });
    rmSync(root, { recursive: true, force: true });
    sh('git', ['-C', REPO, 'worktree', 'add', '--detach', root, String(args.ref)], { stdio: 'inherit' });
    sh('npm', ['ci', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
  }
  packages = PACKAGES.filter((pkg) => !pkg.optional || existsSync(join(root, pkg.dir, 'package.json')));
  // The components and the AI package import the other two, so they build after them.
  for (const dir of ['react-hooklink', 'react-hooklink-data', 'react-hooklink-ui', 'react-hooklink-ai']) {
    if (packages.some((pkg) => pkg.dir === dir)) sh('npm', ['run', 'build', '--workspace', dir], { cwd: root, stdio: 'inherit' });
  }
  for (const pkg of packages) sh('npm', ['pack', '--workspace', pkg.dir, '--pack-destination', tarballs], { cwd: root, stdio: 'inherit' });
  source = { ref: args.ref ?? 'working tree', sha: sh('git', ['-C', root, 'rev-parse', 'HEAD']).stdout.trim() };
}

const files = readdirSync(tarballs).filter((f) => f.endsWith('.tgz'));
const tarballOf = (pkg) => {
  const stem = pkg.name.replace('@', '').replace('/', '-');
  const match = files.find((f) => f.startsWith(`${stem}-`) && /^\d/.test(f.slice(stem.length + 1)));
  if (!match) throw new Error(`No tarball for ${pkg.name} in ${tarballs}`);
  return join(tarballs, match);
};

const base = join(WORK, `base-${arm}`);
rmSync(base, { recursive: true, force: true });
cpSync(FIXTURE, base, { recursive: true });
let manifest = readFileSync(join(base, 'package.json'), 'utf8');
for (const pkg of packages) manifest = manifest.replace(pkg.placeholder, `file:${tarballOf(pkg)}`);
for (const pkg of PACKAGES.filter((p) => !packages.includes(p))) manifest = manifest.replace(new RegExp(`\\n[^\\n]*"${pkg.placeholder}",?`), '');
writeFileSync(join(base, 'package.json'), manifest);
sh('npm', ['install', '--no-audit', '--no-fund'], { cwd: base, stdio: 'inherit' });

const installed = packages.map((pkg) => {
  const dir = join(base, 'node_modules', pkg.name);
  const { version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  // A version and commit alone cannot distinguish local changes to the packaged docs.
  const sha256 = createHash('sha256').update(readFileSync(tarballOf(pkg))).digest('hex');
  return { name: pkg.name, version, sha256, agentsMd: existsSync(join(dir, 'AGENTS.md')), docs: existsSync(join(dir, 'docs', 'index.md')) };
});
writeFileSync(join(base, 'arm.json'), JSON.stringify({ arm, source, installed, prepared: new Date().toISOString() }, null, 2));

for (const pkg of installed) console.log(`${pkg.name} ${pkg.version}: AGENTS.md ${pkg.agentsMd ? 'yes' : 'no'}, docs ${pkg.docs ? 'yes' : 'no'}`);
// Since 1.4 the baseline is the 1.3 release, which has docs. The arm being measured must have them in every package.
const wrong = arm === 'bundled' ? installed.filter((pkg) => !pkg.agentsMd || !pkg.docs) : [];
if (wrong.length) {
  console.error('The bundled arm is missing AGENTS.md or docs/.');
  process.exit(1);
}
console.log(`Ready: ${base}`);
