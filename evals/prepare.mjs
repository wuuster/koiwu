// Builds the three packages for one arm, packs them, and installs them into a copy of the fixture app.
// Every run of that arm then starts from a copy of this install, so agents never need the network.
//
//   node evals/prepare.mjs --arm baseline --ref <git ref>        packages built from a commit (1.2.1, before the docs)
//   node evals/prepare.mjs --arm baseline --npm 1.2.0,0.1.0,0.1.1  core, ui and data as published on npm
//   node evals/prepare.mjs --arm bundled                          packages built from this checkout
//
// The pointer arm uses the bundled install. Output: evals/.work/base-<arm>/ and evals/.work/tarballs/<arm>/.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURE, REPO, WORK, parseArgs, sh } from './lib/common.mjs';

const PACKAGES = [
  { dir: 'react-hooklink', name: '@koiwu/react-hooklink', placeholder: '__CORE__' },
  { dir: 'react-hooklink-ui', name: '@koiwu/react-hooklink-ui', placeholder: '__UI__' },
  { dir: 'react-hooklink-data', name: '@koiwu/react-hooklink-data', placeholder: '__DATA__' },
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
if (args.npm) {
  const versions = String(args.npm).split(',');
  if (versions.length !== 3) throw new Error('--npm takes three versions: core,ui,data');
  PACKAGES.forEach((pkg, i) => sh('npm', ['pack', `${pkg.name}@${versions[i]}`, '--pack-destination', tarballs], { stdio: 'inherit' }));
  source = { npm: Object.fromEntries(PACKAGES.map((pkg, i) => [pkg.name, versions[i]])) };
} else {
  let root = REPO;
  if (args.ref) {
    root = join(WORK, `src-${arm}`);
    if (existsSync(root)) sh('git', ['-C', REPO, 'worktree', 'remove', '--force', root], { check: false });
    rmSync(root, { recursive: true, force: true });
    sh('git', ['-C', REPO, 'worktree', 'add', '--detach', root, String(args.ref)], { stdio: 'inherit' });
    sh('npm', ['ci', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
  }
  // The components import the other two, so they build last.
  for (const dir of ['react-hooklink', 'react-hooklink-data', 'react-hooklink-ui']) {
    sh('npm', ['run', 'build', '--workspace', dir], { cwd: root, stdio: 'inherit' });
  }
  for (const pkg of PACKAGES) sh('npm', ['pack', '--workspace', pkg.dir, '--pack-destination', tarballs], { cwd: root, stdio: 'inherit' });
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
for (const pkg of PACKAGES) manifest = manifest.replace(pkg.placeholder, `file:${tarballOf(pkg)}`);
writeFileSync(join(base, 'package.json'), manifest);
sh('npm', ['install', '--no-audit', '--no-fund'], { cwd: base, stdio: 'inherit' });

const installed = PACKAGES.map((pkg) => {
  const dir = join(base, 'node_modules', pkg.name);
  const { version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  return { name: pkg.name, version, agentsMd: existsSync(join(dir, 'AGENTS.md')), docs: existsSync(join(dir, 'docs', 'index.md')) };
});
writeFileSync(join(base, 'arm.json'), JSON.stringify({ arm, source, installed, prepared: new Date().toISOString() }, null, 2));

for (const pkg of installed) console.log(`${pkg.name} ${pkg.version}: AGENTS.md ${pkg.agentsMd ? 'yes' : 'no'}, docs ${pkg.docs ? 'yes' : 'no'}`);
const wrong = installed.filter((pkg) => (arm === 'baseline' ? pkg.agentsMd || pkg.docs : !pkg.agentsMd || !pkg.docs));
if (wrong.length) {
  console.error(arm === 'baseline' ? 'The baseline must not carry the bundled docs.' : 'The bundled arm is missing AGENTS.md or docs/.');
  process.exit(1);
}
console.log(`Ready: ${base}`);
