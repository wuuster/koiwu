// Runs axe on every built page. Run after `npm run build`. Pages are served from dist/ by Playwright
// itself, at the site's own path, so no server is needed.
import AxeBuilder from '@axe-core/playwright';
import { chromium } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import site from '../site.json' with { type: 'json' };

const dist = resolve('dist');
const base = new URL(site.url).pathname;
const routes = ['', ...readdirSync(dist, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(`${dist}/${e.name}/index.html`)).map((e) => e.name + '/')];

const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: 'reduce' });
// The made-up host keeps analytics off and nothing leaves the machine.
await context.route('**/*', (route) => {
  const url = new URL(route.request().url());
  if (url.hostname !== 'docs.test') return route.abort();
  let file = resolve(dist, decodeURIComponent(url.pathname.slice(base.length)));
  if (url.pathname.endsWith('/')) file = resolve(file, 'index.html');
  return file.startsWith(dist) && existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404, body: '' });
});

const page = await context.newPage();
const failures = [];
for (const path of routes) {
  await page.goto(`http://docs.test${base}${path}`, { waitUntil: 'networkidle' });
  // The sidebar scrolls itself to the current page; a link half under its sticky search box is not a small target.
  await page.evaluate(() => { document.querySelector('#hooks').scrollTop = 0; });
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  for (const v of violations) failures.push(`/${path} ${v.id}: ${v.nodes.length} × ${v.nodes[0].html}`);
}
await browser.close();
console.log(`Checked ${routes.length} pages.`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
