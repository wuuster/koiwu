// Used by the release workflow. Fails unless the tag, package.json and
// CHANGELOG.md agree. With --notes, prints the changelog entry for the version.
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const { version } = JSON.parse(read('package.json'));
const [tag, flag] = process.argv.slice(2);

function fail(message) {
  console.error(message);
  process.exit(1);
}

const expected = `react-hooklink-v${version}`;
if (tag !== expected) {
  fail(`The tag is "${tag}", but package.json says ${version}, so it should be "${expected}".`);
}

const entry = read('CHANGELOG.md')
  .split(/^## /m)
  .find((section) => section.split('\n')[0] === version);
if (!entry) fail(`CHANGELOG.md has no "## ${version}" section.`);

if (flag === '--notes') console.log(entry.slice(version.length).trim());
