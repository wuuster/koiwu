// Stops a deploy when the site would describe versions that people can't install, or that hooklink.org has no docs for.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
// The site describes the versions in released.json, so those are what must be out.
const released = JSON.parse(read('../released.json'));
const hosted = read('../../hosted/build.mjs');
const run = (command, args) => {
  try {
    return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};
const tags = run('git', ['ls-remote', '--tags', 'https://github.com/wuuster/koiwu']);
if (!tags) throw new Error('The release tags could not be read from GitHub.');

const missing = [];
for (const [dir, version] of Object.entries(released)) {
  const name = `@koiwu/${dir}`;
  // The exact version, and that it is the one a plain install gives.
  const latest = run('npm', ['view', name, 'version']);
  const wrong = [
    run('npm', ['view', `${name}@${version}`, 'version']) === version ? '' : 'not on npm',
    latest === version ? '' : `npm installs ${latest || 'nothing'}`,
    tags.includes(`refs/tags/${dir}-v${version}\n`) || tags.endsWith(`refs/tags/${dir}-v${version}`) ? '' : `no tag ${dir}-v${version}`,
    // The docs server answers from the library packages it was built with.
    dir.startsWith('react-') && !new RegExp(`'${dir}': \\[[^\\]]*'${version.replaceAll('.', '\\.')}'`).test(hosted) ? 'not in DOCS in hosted/build.mjs' : '',
  ].filter(Boolean);
  console.log(`${name} ${version}: ${wrong.join(', ') || 'released'}`);
  if (wrong.length) missing.push(name);
}
if (missing.length) {
  console.error('These pages must wait. Publish and tag each version first, then add it to hosted/build.mjs and deploy hooklink.org, or correct released.json.');
  process.exit(1);
}
