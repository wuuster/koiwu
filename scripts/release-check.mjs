// Used by the release workflow, and by CI on every run (so a mistake shows up when it is made, not on the day of the release).
// Checks that a tag, a package's package.json and its CHANGELOG.md agree.
//
//   node scripts/release-check.mjs react-hooklink-data-v0.1.0          check one tag
//   node scripts/release-check.mjs react-hooklink-data-v0.1.0 --notes  print the changelog entry for that version
//   node scripts/release-check.mjs --all                               check the version each package has now
//   node scripts/release-check.mjs --needs react-hooklink-ai           what must be on npm before it is published
//
// A tag is the package's folder name, "-v", and the version: react-hooklink-v1.2.0, react-hooklink-data-v0.1.0, react-hooklink-ui-v0.1.0.
// Options: --root <folder> checks another checkout (the tests use it). When GITHUB_OUTPUT is set, the folder and the package name are
// written to it for the workflow's later steps.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LIBRARIES = ['react-hooklink', 'react-hooklink-data', 'react-hooklink-ui', 'react-hooklink-ai'];
export const TOOLS = ['eslint-plugin-hooklink', 'hooklink-check', 'hooklink-init'];
export const PACKAGES = [...LIBRARIES, ...TOOLS];

// What a package runs or installs without listing it in package.json.
const ALSO_NEEDS = {
  'react-hooklink-ai': ['@koiwu/hooklink-init', '@koiwu/hooklink-check'],
  'hooklink-init': ['@koiwu/eslint-plugin-hooklink'],
};

/** What must already be on npm when a package is published, as `name` or `name@range`. */
export function needs(root, dir) {
  const { peerDependencies, dependencies } = JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'));
  const listed = Object.entries({ ...peerDependencies, ...dependencies }).filter(([name]) => name.startsWith('@koiwu/'));
  const also = (ALSO_NEEDS[dir] ?? []).filter((name) => !listed.some(([known]) => known === name));
  return [...listed.map(([name, range]) => `${name}@${range}`), ...also];
}

/** Finds the folder a tag is for, and says what is wrong if it does not match that package's version. Returns { dir, name, version, entry }. */
export function check(root, tag) {
  const folder = PACKAGES.filter((dir) => tag.startsWith(`${dir}-v`)).sort((a, b) => b.length - a.length)[0];
  if (!folder) {
    throw new Error(`The tag "${tag}" is not one this repository releases. A tag is a package folder (${PACKAGES.join(', ')}), "-v", and the version.`);
  }
  const { name, version } = JSON.parse(readFileSync(join(root, folder, 'package.json'), 'utf8'));
  const expected = `${folder}-v${version}`;
  if (tag !== expected) {
    throw new Error(`The tag is "${tag}", but ${folder}/package.json says ${version}, so it should be "${expected}".`);
  }
  const path = join(root, folder, 'CHANGELOG.md');
  if (!existsSync(path)) throw new Error(`${folder}/CHANGELOG.md does not exist.`);
  const changelog = readFileSync(path, 'utf8');
  const sections = changelog.split(/^## /m);
  const entry = sections.find((section) => section.split('\n')[0] === version);
  if (!entry) {
    const draft = sections.find((section) => section.split('\n')[0].startsWith('Unreleased'));
    throw new Error(
      draft
        ? `${folder}/CHANGELOG.md has "## ${draft.split('\n')[0]}" but no "## ${version}". Rename that heading to "## ${version}" when the version is ready to release.`
        : `${folder}/CHANGELOG.md has no "## ${version}" section.`,
    );
  }
  if (entry.slice(version.length).trim() === '') throw new Error(`The "## ${version}" section of ${folder}/CHANGELOG.md is empty.`);
  return { dir: folder, name, version, entry: entry.slice(version.length).trim() };
}

// What the READMEs say about bundle size, checked against package.json, so the claim cannot drift.
const PURE = ['react-hooklink', 'react-hooklink-data'];
export function facts(root, dir) {
  const read = (file) => readFileSync(join(root, dir, file), 'utf8');
  const pkg = JSON.parse(read('package.json'));
  const problems = [];
  if (pkg.type !== 'module') problems.push('package.json needs "type": "module"');
  const expected = PURE.includes(dir) ? false : ['**/*.css'];
  if (JSON.stringify(pkg.sideEffects) !== JSON.stringify(expected)) problems.push(`package.json needs "sideEffects": ${JSON.stringify(expected)}`);
  const wanted = ['tree-shaking', 'tree-shakable', 'esm', 'es-modules', ...(PURE.includes(dir) ? ['side-effect-free'] : [])];
  const missing = wanted.filter((word) => !pkg.keywords?.includes(word));
  if (missing.length) problems.push(`package.json keywords lack ${missing.join(', ')}`);
  for (const file of ['README.md', 'AGENTS.md']) {
    if (!read(file).includes('Import only what you use.')) problems.push(`${file} lacks the "Import only what you use." sentence`);
  }
  return problems.map((problem) => `${dir}: ${problem}`);
}

function main(argv) {
  const args = argv.slice();
  let root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const at = args.indexOf('--root');
  if (at >= 0) root = resolve(args.splice(at, 2)[1] ?? '.');
  const notes = args.includes('--notes');
  const asked = args.indexOf('--needs');
  if (asked >= 0) {
    for (const need of needs(root, args[asked + 1] ?? '')) console.log(need);
    return;
  }
  const all = args.includes('--all');
  const tag = args.find((arg) => !arg.startsWith('--'));
  try {
    if (all) {
      // A checkout from before 1.6 has no tools.
      const present = PACKAGES.filter((dir) => LIBRARIES.includes(dir) || existsSync(join(root, dir, 'package.json')));
      for (const dir of present) {
        const { version } = JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'));
        const found = check(root, `${dir}-v${version}`);
        console.log(`${found.name} ${found.version}: tag ${dir}-v${found.version} matches package.json and CHANGELOG.md`);
      }
      const problems = LIBRARIES.flatMap((dir) => facts(root, dir));
      if (problems.length) throw new Error(problems.join('\n'));
      return;
    }
    if (!tag) throw new Error('Give the tag to check, or --all.');
    const found = check(root, tag);
    if (notes) console.log(found.entry);
    else if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `dir=${found.dir}\nname=${found.name}\nversion=${found.version}\n`);
    if (!notes) console.log(`${found.name} ${found.version}: tag, package.json and CHANGELOG.md agree.`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
