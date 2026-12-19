import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { check, PACKAGES } from './release-check.mjs';

const script = fileURLToPath(new URL('./release-check.mjs', import.meta.url));
const made = [];
function repo(versions, changelog = (dir, version) => `# Changelog\n\n## ${version}\n\nWhat changed in ${dir}.\n`) {
  const root = mkdtempSync(join(tmpdir(), 'release-check-'));
  made.push(root);
  for (const dir of PACKAGES) {
    mkdirSync(join(root, dir));
    writeFileSync(join(root, dir, 'package.json'), JSON.stringify({ name: `@koiwu/${dir}`, version: versions[dir] }));
    writeFileSync(join(root, dir, 'CHANGELOG.md'), changelog(dir, versions[dir]));
  }
  return root;
}
const versions = { 'react-hooklink': '1.2.0', 'react-hooklink-data': '0.1.0', 'react-hooklink-ui': '0.1.0' };
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('release check', () => {
  it('accepts each package by its own tag, even though one folder name starts with another', () => {
    const root = repo(versions);
    assert.equal(check(root, 'react-hooklink-v1.2.0').dir, 'react-hooklink');
    assert.equal(check(root, 'react-hooklink-data-v0.1.0').dir, 'react-hooklink-data');
    assert.equal(check(root, 'react-hooklink-ui-v0.1.0').name, '@koiwu/react-hooklink-ui');
  });

  it('refuses a tag for another version, another package or nothing we release', () => {
    const root = repo(versions);
    assert.throws(() => check(root, 'react-hooklink-v1.2.1'), /should be "react-hooklink-v1\.2\.0"/);
    assert.throws(() => check(root, 'react-hooklink-data-v1.2.0'), /should be "react-hooklink-data-v0\.1\.0"/);
    assert.throws(() => check(root, 'v1.2.0'), /not one this repository releases/);
    assert.throws(() => check(root, 'react-hooklink-docs-v1.0.0'), /not one this repository releases/);
  });

  it('says what to rename when the heading is still a draft', () => {
    const root = repo(versions, (dir, version) => `# Changelog\n\n## Unreleased (${version})\n\nSomething.\n`);
    assert.throws(() => check(root, 'react-hooklink-v1.2.0'), /Unreleased \(1\.2\.0\).*Rename that heading to "## 1\.2\.0"/);
  });

  it('refuses a changelog with no entry, or an empty one', () => {
    assert.throws(() => check(repo(versions, () => '# Changelog\n\n## 0.9.0\n\nOld.\n'), 'react-hooklink-ui-v0.1.0'), /no "## 0\.1\.0" section/);
    assert.throws(() => check(repo(versions, (dir, version) => `# Changelog\n\n## ${version}\n\n## 0.0.1\n\nOld.\n`), 'react-hooklink-ui-v0.1.0'), /is empty/);
  });

  it('prints only the entry for --notes, and writes the folder for the workflow', () => {
    const root = repo(versions);
    const notes = execFileSync('node', [script, 'react-hooklink-data-v0.1.0', '--notes', '--root', root], { encoding: 'utf8' });
    assert.equal(notes.trim(), 'What changed in react-hooklink-data.');
    const output = join(root, 'out.txt');
    execFileSync('node', [script, 'react-hooklink-ui-v0.1.0', '--root', root], { env: { ...process.env, GITHUB_OUTPUT: output } });
    assert.match(readFileSync(output, 'utf8'), /^dir=react-hooklink-ui\nname=@koiwu\/react-hooklink-ui\nversion=0\.1\.0\n$/);
  });

  it('--all checks the version each package has now and fails if any one is not ready', () => {
    const ok = spawnSync('node', [script, '--all', '--root', repo(versions)], { encoding: 'utf8' });
    assert.equal(ok.status, 0);
    assert.match(ok.stdout, /@koiwu\/react-hooklink 1\.2\.0/);
    const draft = spawnSync('node', [script, '--all', '--root', repo(versions, (dir, version) => (dir === 'react-hooklink-data' ? `## Unreleased (${version})\n\nx\n` : `## ${version}\n\nx\n`))], { encoding: 'utf8' });
    assert.equal(draft.status, 1);
    assert.match(draft.stderr, /react-hooklink-data\/CHANGELOG\.md/);
  });

  it('the changelogs in this repository are ready for the versions in their package.json files', () => {
    const run = spawnSync('node', [script, '--all'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });
});
