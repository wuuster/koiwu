// Stops a deploy when the site would describe versions that are not on npm.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

let failed = false;
for (const dir of ['react-hooklink', 'react-hooklink-data', 'react-hooklink-ui', 'react-hooklink-ai']) {
  const { name, version } = JSON.parse(readFileSync(new URL(`../../${dir}/package.json`, import.meta.url), 'utf8'));
  const published = execFileSync('npm', ['view', name, 'version'], { encoding: 'utf8' }).trim();
  console.log(`${name}: site ${version}, npm ${published}`);
  if (version !== published) failed = true;
}
if (failed) {
  console.error('The site would not match npm. Publish first, or deploy from the released commit.');
  process.exit(1);
}
