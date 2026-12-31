// Puts everything the server needs in hosted/out/: one JavaScript file, the docs of the released
// packages as npm has them, the nginx files and the setup script.
//
//   node hosted/build.mjs              with the docs chatbot, which answers from website/dist: build the site first
//   node hosted/build.mjs --mcp-only   without it; a chatbot already on the server is left as it is
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Released versions only: the hosted docs must not describe what npm does not have. Each release is kept, so
// a project is answered from the version it has (`/mcp?core=1.3.0`); add the new one here after each release.
// Releases before these shipped no docs.
const DOCS = {
  'react-hooklink': ['1.3.0', '1.5.0', '1.6.0', '1.7.0'],
  'react-hooklink-ui': ['0.2.0', '0.2.1', '0.2.2', '0.2.3'],
  'react-hooklink-data': ['0.2.0', '0.2.1', '0.2.2', '0.2.3'],
  'react-hooklink-ai': ['0.1.0', '0.1.1', '0.1.2'],
};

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
for (const [name, versions] of Object.entries(DOCS)) {
  for (const pinned of versions) {
    const [pack] = JSON.parse(execFileSync('npm', ['pack', `@koiwu/${name}@${pinned}`, '--json', '--pack-destination', downloads], { encoding: 'utf8' }));
    const into = join(out, 'app', 'docs', name, pinned);
    mkdirSync(into, { recursive: true });
    execFileSync('tar', ['-xzf', join(downloads, pack.filename), '-C', into, '--strip-components', '1', 'package/package.json', 'package/AGENTS.md', 'package/docs']);
  }
}
rmSync(downloads, { recursive: true });

if (!process.argv.includes('--mcp-only')) {
  // The chatbot must know the same site that visitors read, so it is built from the site's own pages.
  const site = join(here, '..', 'website', 'dist');
  if (!existsSync(join(site, 'llms.txt'))) throw new Error('website/dist has no built site for the chatbot. Run "npm run build --workspace website" first, or pass --mcp-only.');
  const released = JSON.parse(readFileSync(join(here, '..', 'website', 'released.json'), 'utf8'))['react-hooklink'];
  if (!readFileSync(join(site, 'llms.txt'), 'utf8').startsWith(`# Hooklink ${released} `)) throw new Error(`website/dist is not the site for ${released}. Build it again.`);
  const node = { bundle: true, platform: 'node', format: 'esm', target: 'node22' };
  // The Anthropic client asks for a few of Node's own modules with require, which a module file doesn't have.
  const banner = { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" };
  esbuild.buildSync({ ...node, banner, entryPoints: [join(here, 'ask', 'main.ts')], outfile: join(out, 'app', 'ask.mjs') });
  esbuild.buildSync({ ...node, entryPoints: [join(here, 'ask', 'questions.ts')], outfile: join(out, 'app', 'questions.mjs') });
  mkdirSync(join(out, 'app', 'pages'));
  for (const file of readdirSync(site)) if (file.endsWith('.md')) cpSync(join(site, file), join(out, 'app', 'pages', file));
  cpSync(join(here, 'ask', 'ask.env.example'), join(out, 'ask.env.example'));
}

cpSync(join(here, 'nginx'), join(out, 'nginx'), { recursive: true });
cpSync(join(here, 'logrotate.conf'), join(out, 'logrotate.conf'));
cpSync(join(here, 'setup.sh'), join(out, 'setup.sh'));
cpSync(join(here, 'ecosystem.config.cjs'), join(out, 'app', 'ecosystem.config.cjs'));
console.log(`Built ${out}`);
