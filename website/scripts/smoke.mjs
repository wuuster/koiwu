// Regression checks against the built site. No external service is contacted.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { chromium, expect } from '@playwright/test';

const dist = resolve('dist');
const site = JSON.parse(readFileSync('site.json', 'utf8')).url;
const markdown = name => readFileSync(resolve(dist, name + '.md'), 'utf8');
const released = JSON.parse(readFileSync('released.json', 'utf8'));
const versions = {
  '@koiwu/react-hooklink': released['react-hooklink'],
  '@koiwu/react-hooklink-ui': released['react-hooklink-ui'],
  '@koiwu/react-hooklink-data': released['react-hooklink-data'],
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

  const featured = page.getByRole('navigation', { name: 'Find Hooklink on' });
  const featuredUrls = await featured.locator('a[href^="https:"]').evaluateAll(links => links.map(link => link.href));
  assert.equal(featuredUrls.length, 6);
  await expect(page.locator('footer').getByRole('link', { name: 'Ecosystem' })).toHaveAttribute('href', '/ecosystem/');
  await featured.getByRole('link', { name: 'Explore the ecosystem' }).click();
  await expect(page).toHaveURL('http://docs.test/ecosystem/');
  await expect(page.locator('h1')).toHaveText('Ecosystem');
  await expect(page).toHaveTitle(/^Hooklink Ecosystem/);
  const sitemap = readFileSync(resolve(dist, 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('<loc>' + site + 'ecosystem/</loc>'));
  const directory = page.locator('#details');
  const destinations = await directory.locator('a').evaluateAll(links => links.map(link => link.href));
  assert.equal(new Set(destinations).size, destinations.length);
  for (const url of featuredUrls) assert.ok(destinations.includes(url), url);
  const directoryMarkdown = markdown('ecosystem');
  const html = readFileSync(resolve(dist, 'ecosystem/index.html'), 'utf8');
  for (const url of destinations) {
    assert.equal(new URL(url).protocol, 'https:');
    assert.notEqual(new URL(url).hostname, new URL(site).hostname);
    assert.ok(!sitemap.includes(url), url);
    assert.ok(directoryMarkdown.includes('](' + url + ')') && html.includes('href="' + url + '"'), url);
  }
  const chooser = directory.getByRole('group', { name: 'Select a package to update the links below.' });
  await expect(chooser.locator('legend')).toBeVisible();
  const choices = chooser.getByRole('radio');
  await expect(choices).toHaveCount(Object.keys(released).length);
  await choices.first().focus();
  for (const radio of await choices.all()) {
    await expect(radio).toBeChecked();
    const pkg = await radio.inputValue();
    assert.ok(Object.hasOwn(released, pkg.slice('@koiwu/'.length)));
    const links = directory.locator('.package-links:visible');
    await expect(links.locator('code')).toHaveText(pkg);
    const label = await radio.evaluate(input => input.labels[0].textContent);
    const titles = ['npm', 'Yarn', 'React Library Hub', 'npmx', 'jsDelivr', 'UNPKG'].map(site => `View ${label} on ${site}`);
    await expect(links.locator('strong')).toHaveText(titles);
    for (const title of titles) assert.ok(directoryMarkdown.includes('[' + title + ']('), title);
    await expect(links.locator('a[href^="https://www.npmjs.com/"]')).toHaveAttribute('href', 'https://www.npmjs.com/package/' + pkg);
    await expect(links.locator('a[href^="https://reactlibraryhub.vercel.app/"]')).toHaveAttribute('href',
      'https://reactlibraryhub.vercel.app/library/' + pkg.slice(1).replace('/', '~'));
    await page.keyboard.press('ArrowRight');
  }
  await expect(choices.first()).toBeChecked();
  await expect.poll(() => directory.locator('img').evaluateAll(images => images.every(img => img.naturalWidth > 0))).toBe(true);
  console.log('PASS: ecosystem links, images, keyboard package selection and static exports');

  for (const [route, source] of [
    ['getting-started', 'learn.ts'], ['validate-form-zod', 'newGuides.ts'],
    ['components', 'guides.ts'], ['changelog', 'changelog.ts'], ['ecosystem', 'ecosystem.ts'],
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
