// Stops a deploy when the site would describe versions that are not on npm.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// The site describes the versions in released.json, so those are what must be on npm.
const released = JSON.parse(readFileSync(new URL('../released.json', import.meta.url), 'utf8'));
let failed = false;
for (const [dir, version] of Object.entries(released)) {
  const name = `@koiwu/${dir}`;
  const published = execFileSync('npm', ['view', name, 'version'], { encoding: 'utf8' }).trim();
  console.log(`${name}: site ${version}, npm ${published}`);
  if (version !== published) failed = true;
}
if (failed) {
  console.error('The site would not match npm. Publish first, or correct released.json.');
  process.exit(1);
}
