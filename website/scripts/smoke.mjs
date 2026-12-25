// Regression checks against the built site. No external service is contacted.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { chromium, expect } from '@playwright/test';

const dist = resolve('dist');
const manifest = name => JSON.parse(readFileSync(`../${name}/package.json`, 'utf8'));
const versions = {
  '@koiwu/react-hooklink': manifest('react-hooklink').version,
  '@koiwu/react-hooklink-ui': manifest('react-hooklink-ui').version,
  '@koiwu/react-hooklink-data': manifest('react-hooklink-data').version,
};
const core = versions['@koiwu/react-hooklink'];
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'docs.test') return route.abort();
    let file = resolve(dist, '.' + decodeURIComponent(url.pathname));
    if (url.pathname.endsWith('/')) file = resolve(file, 'index.html');
    return file.startsWith(dist + sep) && existsSync(file)
      ? route.fulfill({ path: file }) : route.fulfill({ status: 404, path: resolve(dist, '404.html') });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const open = path => page.goto('http://docs.test/' + path, { waitUntil: 'networkidle' });
  await open('');
  await expect(page.locator('header .brand sup')).toHaveText(core);
  await expect(page).toHaveTitle(new RegExp(`Hooklink ${core.split('.').slice(0, 2).join('\\.')}`));
  console.log('PASS: homepage version matches installed packages');

  for (const [route, source] of [
    ['getting-started', 'learn.ts'], ['validate-form-zod', 'newGuides.ts'],
    ['components', 'guides.ts'], ['changelog', 'changelog.ts'],
  ]) {
    await open(route + '/');
    await expect(page.getByRole('link', { name: 'Edit on GitHub', exact: true }))
      .toHaveAttribute('href', 'https://github.com/wuuster/koiwu/edit/master/website/src/' + source);
  }
  console.log('PASS: edit links point to their actual source files');

  for (const route of ['useBoolean', 'getting-started', 'Combobox']) {
    await open('#' + route);
    await expect(page).toHaveURL('http://docs.test/' + route + '/');
  }
  console.log('PASS: legacy hook, guide and component URLs redirect');

  await page.setViewportSize({ width: 390, height: 844 });
  await open('useBoolean/');
  const menu = page.getByRole('button', { name: 'Documentation menu', exact: true });
  await menu.click();
  await expect(page.getByRole('dialog', { name: 'Documentation', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Getting started', exact: true }).click();
  await expect(page.locator('h1')).toBeFocused();
  await expect(page.getByRole('dialog', { name: 'Documentation', exact: true })).toHaveCount(0);
  await expect(page.locator('.snippet').first()).toContainText('@koiwu/react-hooklink@' + core);
  await menu.click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  console.log('PASS: drawer navigation focuses the heading; dismissal restores the opener');

  await page.getByRole('button', { name: 'Search documentation', exact: true }).click();
  const query = page.getByRole('combobox', { name: 'Search guides, APIs and code', exact: true });
  await query.fill('useDebounce');
  await query.press('Enter');
  await expect(page).toHaveURL('http://docs.test/useDebounce/');
  await expect(page.locator('h1')).toBeFocused();
  await page.setViewportSize({ width: 320, height: 740 });
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  await settings.press('Enter');
  await page.locator('#display-settings').getByText('Light').click();
  await expect(page.locator('html')).toHaveAttribute('data-hl-theme', 'light');
  await page.locator('#display-settings').getByText('Dark').click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Increase text size', exact: true }).click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.getByRole('button', { name: 'Text size 150%, reset to 100%', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();
  await expect(settings).toHaveAttribute('aria-expanded', 'false');
  console.log('PASS: search navigation and 150% text at 320px width');

  const share = page.getByRole('button', { name: 'Share page', exact: true });
  await expect(share).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Download Markdown', exact: true })).toHaveCount(1);
  await share.click();
  const shareList = page.getByRole('list', { name: 'Share this page', exact: true });
  await expect(shareList).toBeVisible();
  const shareUrl = new URL(await shareList.getByRole('link', { name: 'LinkedIn', exact: true }).getAttribute('href'));
  assert.equal(shareUrl.searchParams.get('url'), 'https://hooklink.github.io/useDebounce/');
  await shareList.getByRole('button', { name: 'Copy link', exact: true }).focus();
  await page.keyboard.press('Escape');
  await expect(shareList).toHaveCount(0);
  await expect(share).toBeFocused();
  console.log('PASS: one share menu, one download action, canonical links and Escape focus');

  await page.setViewportSize({ width: 1280, height: 800 });
  await open('DataTable/');
  await expect(page.locator('.source-status')).toContainText('5,000');
  await page.getByRole('button', { name: 'Edit this example', exact: true }).click();
  const frame = page.frameLocator('iframe[title="Example preview"]');
  await expect(frame.locator('#app')).toContainText('5,000');
  await expect(frame.locator('#error')).toBeEmpty();
  const deps = JSON.parse(await page.locator('input[name="project[dependencies]"]').inputValue());
  for (const [name, version] of Object.entries(versions)) assert.equal(deps[name], version);
  console.log('PASS: worker-backed table preview and matching exported dependencies');

  const markdown = name => readFileSync(resolve(dist, name + '.md'), 'utf8');
  for (const name of ['DataTable', 'BarChart']) {
    assert.ok(markdown(name).includes("import '@koiwu/react-hooklink-ui/forms.css';"));
    assert.ok(markdown(name).includes("import '@koiwu/react-hooklink-ui/table.css';"));
  }
  assert.ok(markdown('changelog').includes('## ' + core));
  assert.ok(markdown('changelog').includes('Bundled documentation'));
  assert.equal(markdown('versions/' + core), readFileSync('../react-hooklink/README.md', 'utf8'));
  assert.deepEqual(errors, []);
  console.log('PASS: complete Markdown downloads, current README archive, and no runtime errors');
} finally {
  await browser.close();
}
