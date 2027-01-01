// Use a fresh context and the built site only. Optional screenshots are review artifacts.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { chromium, expect } from '@playwright/test';

const dist = resolve(process.env.SITE_DIST || 'dist');
const output = process.env.SITE_SNAPSHOTS;
if (output) mkdirSync(output, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const file = resolve(dist, '.' + url.pathname, url.pathname.endsWith('/') ? 'index.html' : '');
    return url.hostname === 'docs.test' && file.startsWith(dist + sep) && existsSync(file)
      ? route.fulfill({ path: file }) : route.abort();
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const routes = ['', 'useDebounce', 'createSelectableContext', 'Combobox', 'ToolCall',
    'useFormSuggestions', 'DataTable', 'charts', 'getting-started', 'mcp-server', 'benchmarks', 'ecosystem'];
  for (const [width, theme, size] of [[1440,'dark',100],[1024,'light',100],[768,'dark',100],[390,'dark',100],[320,'light',150]]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('http://docs.test/');
    await page.evaluate(pref => localStorage.setItem('hooklink:appearance', JSON.stringify(pref)), { theme, size });
    for (const name of routes) {
      if (process.env.SITE_DIST && name === 'ecosystem' && !existsSync(resolve(dist, name, 'index.html'))) continue;
      await page.goto('http://docs.test/' + (name ? name + '/' : ''));
      await page.locator('.lab-loading').first().waitFor({ state: 'hidden' });
      await page.evaluate(() => document.fonts.ready);
      const label = (name || 'home') + '-' + width;
      if (output) await page.screenshot({ path: resolve(output, label + '.png'), animations: 'disabled' });
      if (process.env.SITE_DIST) continue; // Capture the previous build before applying new rules.
      const layout = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        template: document.querySelector('.page').dataset.template,
        title: parseFloat(getComputedStyle(document.querySelector('h1')).fontSize),
        body: parseFloat(getComputedStyle(document.body).fontSize),
        splitLabels: [...document.querySelectorAll('.package-picker [data-package]')].filter(label => {
          const range = document.createRange();
          range.selectNodeContents(label);
          return range.getClientRects().length > 1 || label.scrollWidth > label.clientWidth;
        }).map(label => label.textContent),
        // A gradient that isn't clipped to its letters is a solid box behind the words.
        boxed: [...document.querySelectorAll('h1 em, h2 em')].filter(em => {
          const style = getComputedStyle(em);
          return style.backgroundImage !== 'none' && style.backgroundClip !== 'text';
        }).map(em => em.textContent),
      }));
      for (const words of layout.boxed) errors.push(label + ': a box behind "' + words + '"');
      for (const name of layout.splitLabels) errors.push(label + ': package label does not fit: ' + name);
      if (name === 'ecosystem') {
        const colors = await page.locator('.package-picker [data-package]').evaluateAll(items => items.map(item => getComputedStyle(item).color));
        assert.ok(colors.length > 0, label + ': missing package labels');
        assert.equal(new Set(colors).size, colors.length, label + ': repeated package color');
      }
      if (layout.width > width) errors.push(label + ': overflow ' + layout.width);
      if (layout.template === 'reference') {
        if (layout.title <= layout.body) errors.push(label + ': title too small');
        const bar = page.locator('#demo [data-demo-toolbar]');
        await expect(bar).toHaveCount(1);
        await expect(bar.locator('button').first()).toHaveText('Live demo');
        // A click that lands before the page has hydrated does nothing, so try again until the code shows.
        // Code only ever turns the code view on, so a second click is harmless.
        await expect(async () => {
          await bar.getByRole('button', { name: 'Code', exact: true }).click();
          await expect(page.locator('#demo pre').last()).toBeVisible({ timeout: 1000 });
        }).toPass({ timeout: 15000 });
        await bar.getByRole('button', { name: 'Live demo' }).click();
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log('Checked representative pages across 5 viewport and appearance settings.');
} finally {
  await browser.close();
}
