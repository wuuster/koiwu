// Tries the Ask panel in a browser. It builds the app with the panel on, and stands in for hooklink.org/ask, so nothing
// leaves the machine and no model is asked. Run after `npm run build`, which makes the files in .generated.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium, expect } from '@playwright/test';
import { build } from 'vite';

const dist = resolve('.vite/dist-ask');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const ANSWER = [
  'Use [useDebounce](https://hooklink.github.io/useDebounce/). ', 'It waits until typing stops.\n\n',
  "```tsx\nimport { useDebounce } from '@koiwu/react-hooklink';\n\n", 'const query = useDebounce(text, 300);\n```\n\n',
  '- `text` is the **value**\n- 300 is the wait\n\n',
  'Not <img src=x onerror="window.hacked=1">, [this](javascript:window.hacked=1) or [that](https://evil.example/).',
];
const asked = [];
const rated = [];
const left = [];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const body = async (req) => JSON.parse(Buffer.concat(await req.toArray()).toString());

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname === '/ask/feedback') {
    rated.push(await body(req));
    return res.writeHead(204).end();
  }
  if (pathname === '/ask') {
    const question = await body(req);
    asked.push(question);
    if (question.question === 'off') return res.writeHead(503).end('The docs assistant is turned off.');
    if (question.question === 'odd') return res.writeHead(502).end('<html>Bad gateway</html>');
    res.on('close', () => { if (!res.writableFinished) left.push(question.question); });
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'x-answer-id': `answer-${asked.length}` });
    if (question.question === 'break') {
      res.write('Half an');
      await wait(100);
      return res.destroy();
    }
    for (const piece of question.question === 'slow' ? Array.from({ length: 100 }, (_, i) => `word${i} `) : ANSWER) {
      if (res.destroyed) return;
      res.write(piece);
      await wait(40);
    }
    return res.end();
  }
  let file = resolve(dist, '.' + decodeURIComponent(pathname));
  if (!file.startsWith(dist + sep) || !existsSync(file) || !extname(file)) file = resolve(dist, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const home = `http://127.0.0.1:${server.address().port}/`;

process.env.VITE_ASK_URL = `${home}ask`;
await build({ logLevel: 'error', build: { outDir: dist, emptyOutDir: true, copyPublicDir: false } });

const browser = await chromium.launch();
try {
  const open = async (viewport, light = false) => {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
    if (light) await context.addInitScript(() => localStorage.setItem('hooklink:appearance', JSON.stringify({ theme: 'light', size: 100 })));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(home + 'useInterval/');
    const panel = page.getByRole('dialog', { name: 'Ask the docs' });
    return { page, errors, panel, box: panel.getByRole('textbox', { name: 'Your question' }), start: page.getByRole('button', { name: 'Ask', exact: true }).first() };
  };

  const { page, errors, panel, box, start } = await open({ width: 1280, height: 800 });
  await start.click();
  await expect(box).toBeFocused();
  await expect(panel).toContainText('Answers are written by AI and can be wrong');
  await box.fill('   ');
  await box.press('Enter');
  assert.equal(asked.length, 0);
  await panel.getByRole('button', { name: 'How do I debounce a search box?' }).click();
  await expect(panel.getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(panel.getByText('300 is the wait')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Yes' })).toBeVisible();
  const { chat, ...first } = asked[0];
  assert.deepEqual(first, { question: 'How do I debounce a search box?', page: 'useInterval', history: [] });
  assert.match(chat, /^[\w-]{36}$/);
  console.log('PASS: a question is sent with the page it was asked on, and its answer streams in');

  const answer = panel.locator('[data-hl-role=assistant]');
  await expect(answer.locator('pre')).toHaveText("import { useDebounce } from '@koiwu/react-hooklink';\n\nconst query = useDebounce(text, 300);");
  await expect(answer.locator('li strong')).toHaveText('value');
  assert.deepEqual(await answer.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href'))), ['/useDebounce/']);
  assert.equal(await answer.locator('img').count(), 0);
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  console.log('PASS: code, lists and links to this site are drawn; HTML and other links are not');

  await panel.getByRole('button', { name: 'Yes' }).click();
  await expect(panel.getByText('Thanks for saying.')).toBeVisible();
  await expect.poll(() => rated).toEqual([{ id: 'answer-1', helpful: true }]);

  await box.fill('slow');
  await box.press('Enter');
  await expect(panel.getByText('word3 ')).toBeVisible();
  assert.deepEqual(asked[1].history, [{ role: 'user', content: 'How do I debounce a search box?' }, { role: 'assistant', content: ANSWER.join('') }]);
  assert.equal(asked[1].chat, chat);
  await panel.getByRole('button', { name: 'Stop' }).click();
  await expect.poll(() => left).toEqual(['slow']);
  await expect(panel.getByRole('button', { name: 'Ask', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Yes' })).toHaveCount(0);
  console.log('PASS: thumbs, a follow-up with the chat so far, and Stop, which ends the request');

  for (const [question, said] of [['off', 'The docs assistant is turned off.'], ['odd', 'The answer failed. Try again.'], ['break', 'The answer failed. Try again.']]) {
    await box.fill(question);
    await box.press('Enter');
    await expect(panel.getByRole('alert')).toHaveText(said);
  }
  assert.ok(asked.every(({ history }) => history.length <= 4));
  console.log('PASS: a failure is explained, in the server’s words when they are meant for people');

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(start).toBeFocused();
  await start.click();
  await expect(panel.getByText('300 is the wait')).toBeVisible();
  await panel.getByRole('link', { name: 'useDebounce' }).click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('useDebounce');
  await start.click();
  await panel.getByRole('button', { name: 'Start over' }).click();
  await box.fill('again');
  await box.press('Enter');
  await expect.poll(() => asked.at(-1)).toMatchObject({ page: 'useDebounce', history: [] });
  assert.notEqual(asked.at(-1).chat, chat);
  await page.keyboard.press('Escape');
  console.log('PASS: Escape, focus, a chat that is still there when reopened, links and Start over');

  await page.keyboard.press('/');
  await page.getByRole('combobox', { name: /Search guides/ }).fill('zzz calendar');
  await page.getByRole('button', { name: 'Ask the docs instead' }).click();
  await expect(box).toHaveValue('zzz calendar');
  assert.deepEqual(errors, []);
  console.log('PASS: a search that finds nothing can be asked instead');

  for (const [viewport, light] of [[{ width: 1280, height: 800 }, false], [{ width: 320, height: 640 }, true]]) {
    const small = await open(viewport, light);
    assert.equal(await small.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await small.start.click();
    await expect(small.box).toBeFocused();
    const scan = async (when) => {
      const { violations } = await new AxeBuilder({ page: small.page }).include('.ask').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      assert.deepEqual(violations.map(({ id, nodes }) => [when, id, nodes[0].html]), []);
    };
    await scan('empty');
    await small.box.fill('How?');
    await small.box.press('Enter');
    await expect(small.panel.getByRole('button', { name: 'Yes' })).toBeVisible();
    await scan('answered');
    const { bottom } = await small.panel.evaluate((dialog) => dialog.getBoundingClientRect());
    assert.ok(bottom <= viewport.height, 'the panel fits on the screen');
    if (process.env.ASK_SHOTS) await small.page.screenshot({ path: `${process.env.ASK_SHOTS}/ask-${viewport.width}.png` });
    assert.deepEqual(small.errors, []);
  }
  console.log('PASS: accessible and in bounds, on a desktop in dark and a small phone in light');
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
  rmSync(dist, { recursive: true, force: true });
}
