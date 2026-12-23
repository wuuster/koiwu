// Puts everything the server needs in hosted/out/: one JavaScript file, the docs of the released
// packages as npm has them, the nginx files and the setup script.
//
//   node hosted/build.mjs
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Released versions only: the hosted docs must not describe what npm does not have. Add the AI
// package here once it is published.
const DOCS = { 'react-hooklink': '1.3.0', 'react-hooklink-ui': '0.2.0', 'react-hooklink-data': '0.2.0' };

const here = fileURLToPath(new URL('.', import.meta.url));
const out = join(here, 'out');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'app'), { recursive: true });

const { version } = JSON.parse(readFileSync(join(here, '..', 'react-hooklink-ai', 'package.json'), 'utf8'));
const esbuild = createRequire(join(here, '..', 'react-hooklink-ai', 'package.json'))('esbuild');
esbuild.buildSync({
  entryPoints: [join(here, 'server.ts')],
  outfile: join(out, 'app', 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  define: { VERSION: JSON.stringify(version) },
});

const downloads = join(out, 'downloads');
mkdirSync(downloads);
for (const [name, pinned] of Object.entries(DOCS)) {
  const [pack] = JSON.parse(execFileSync('npm', ['pack', `@koiwu/${name}@${pinned}`, '--json', '--pack-destination', downloads], { encoding: 'utf8' }));
  const into = join(out, 'app', 'docs', 'node_modules', '@koiwu', name);
  mkdirSync(into, { recursive: true });
  execFileSync('tar', ['-xzf', join(downloads, pack.filename), '-C', into, '--strip-components', '1', 'package/package.json', 'package/AGENTS.md', 'package/docs']);
}
rmSync(downloads, { recursive: true });

cpSync(join(here, 'nginx'), join(out, 'nginx'), { recursive: true });
cpSync(join(here, 'setup.sh'), join(out, 'setup.sh'));
cpSync(join(here, 'ecosystem.config.cjs'), join(out, 'app', 'ecosystem.config.cjs'));
console.log(`Built ${out}`);
