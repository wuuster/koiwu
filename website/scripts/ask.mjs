// Tries the Ask panel in a browser. It builds the app with the panel on, and stands in for hooklink.org/ask, so nothing
// leaves the machine and no model is asked. Run after `npm run build`, which makes the files in .generated.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium, expect } from '@playwright/test';
import { build } from 'vite';
import { parseAnswer } from '../src/askMarkdown.ts';

const dist = resolve('.vite/dist-ask');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const ANSWER = [
  'Use [useDebounce](https://hooklink.github.io/useDebounce/). ', 'It waits until typing stops.\n\n',
  "```tsx\nimport { useDebounce } from '@koiwu/react-hooklink';\n\n", 'const query = useDebounce(text, 300);\n```\n\n',
  '- `text` is the **value**\n- 300 is the wait\n\n',
  'Not <img src=x onerror="window.hacked=1">, [this](javascript:window.hacked=1) or [that](https://evil.example/).',
];
// Three backticks in the middle of a line are not a code block, so the link after them is drawn, and the server checks it.
const INLINE = 'Not a block: ```\nsee [useThrottle](https://hooklink.github.io/useThrottle/) ``` here.';
// An answer near the longest, in letters of three bytes each, so two of them are more than the server takes in one request.
const LONG = `Use [useDebounce](https://hooklink.github.io/useDebounce/). ${'字'.repeat(5900)}`;
const asked = [];
const rated = [];
/** Replies to the next thumbs: a status each, then 204. */
const thumbs = [];
const left = [];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const body = async (req) => JSON.parse(Buffer.concat(await req.toArray()).toString());

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname === '/ask/feedback') {
    rated.push(await body(req));
    return res.writeHead(thumbs.shift() ?? 204).end();
  }
  if (pathname === '/ask') {
    const question = await body(req);
    asked.push(question);
    if (question.question === 'off') return res.writeHead(503).end('The docs assistant is turned off.');
    if (question.question === 'never') return res.on('close', () => left.push('never'));
    if (question.question === 'odd') return res.writeHead(502).end('<html>Bad gateway</html>');
    res.on('close', () => { if (!res.writableFinished) left.push(question.question); });
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'x-answer-id': `answer-${asked.length}` });
    if (question.question === 'break') {
      res.write('Half an');
      await wait(100);
      return res.destroy();
    }
    for (const piece of question.question === 'slow' ? Array.from({ length: 100 }, (_, i) => `word${i} `) : question.question === 'inline' ? [INLINE] : question.question === 'long' ? [LONG] : ANSWER) {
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
    // What a screen reader is told, read from the browser's own accessibility tree: with the panel open, nothing outside it is there.
    const cdp = await context.newCDPSession(page);
    const exposed = async () => {
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const byId = new Map(nodes.map((node) => [node.nodeId, node]));
      const wordsOf = (node) => (node.role?.value === 'StaticText' ? node.name.value : (node.childIds ?? []).map((id) => (byId.has(id) ? wordsOf(byId.get(id)) : '')).join(''));
      const live = nodes.filter((node) => !node.ignored && node.properties?.some(({ name, value }) => name === 'live' && ['polite', 'assertive'].includes(value.value)));
      return live.map(wordsOf).map((words) => words.trim()).filter(Boolean);
    };
    // Each message as it is added, in order. The announcer takes them out again after 5 seconds, so the tree alone would be a race.
    await page.evaluate(() => {
      window.told = [];
      new MutationObserver((changes) => {
        for (const { target, addedNodes } of changes) if (target.matches?.('dialog.ask [role=status], dialog.ask [role=alert]')) window.told.push(...[...addedNodes].map((node) => node.textContent));
      }).observe(document.body, { childList: true, subtree: true });
    });
    /** Exactly these messages since the last time, and the last of them where a screen reader can find it. */
    const hears = async (...messages) => {
      await expect.poll(() => page.evaluate(() => window.told)).toEqual(messages);
      assert.ok((await exposed()).some((words) => words.includes(messages.at(-1))), `out of reach: ${messages.at(-1)}`);
      await page.evaluate(() => { window.told = []; });
    };
    return { hears, page, errors, panel, box: panel.getByRole('textbox', { name: 'Your question' }), start: page.getByRole('button', { name: 'Ask', exact: true }).first() };
  };

  const { hears, page, errors, panel, box, start } = await open({ width: 1280, height: 800 });
  await start.click();
  await expect(box).toBeFocused();
  await expect(panel).toContainText('Answers are written by AI and can be wrong');
  await box.fill('   ');
  await box.press('Enter');
  assert.equal(asked.length, 0);
  await panel.getByRole('button', { name: 'How do I debounce a search box?' }).click();
  await expect(panel.getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(panel.locator('.ask-messages').getByText('300 is the wait')).toBeVisible();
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

  await hears('Looking in the docs', 'Use useDebounce. It waits until typing stops. There is a code example. text is the value 300 is the wait Not <img src=x onerror="window.hacked=1">, this or that.');
  console.log('PASS: the answer is announced once, inside the open panel');

  {
    const other = await open({ width: 1280, height: 800 });
    await other.start.click();
    await other.box.fill('inline');
    await other.box.press('Enter');
    const drawn = other.panel.locator('[data-hl-role=assistant]');
    await expect(other.panel.getByRole('button', { name: 'Yes' })).toBeVisible();
    assert.equal(await drawn.locator('pre').count(), 0);
    assert.deepEqual(parseAnswer(INLINE).flatMap((block) => block.content).filter((part) => part.type === 'link').map((part) => new URL(part.url).pathname), ['/useThrottle/']);
    assert.deepEqual(await drawn.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href'))), ['/useThrottle/']);
    await other.hears('Looking in the docs', 'Not a block: ``` see useThrottle ``` here.');
    await other.page.context().close();
    asked.pop();
    console.log('PASS: a link between backticks in a line is drawn as the server reads it');
  }

  {
    const other = await open({ width: 1280, height: 800 });
    await other.start.click();
    const before = asked.length;
    for (const [i, question] of ['long', 'long', 'and then?'].entries()) {
      await other.box.fill(question);
      await other.box.press('Enter');
      await expect.poll(() => asked.length).toBe(before + i + 1);
      await expect(other.panel.getByRole('button', { name: 'Ask', exact: true })).toBeVisible();
    }
    // The older question and its answer were left out, so that the request fits.
    assert.equal(asked.at(-1).history.length, 2);
    assert.ok(Buffer.byteLength(JSON.stringify(asked.at(-1))) <= 32 * 1024);
    await other.page.context().close();
    asked.splice(before);
    console.log('PASS: a long chat still fits in a request');
  }

  // A thumb that is not taken can be given again, from the keyboard, without losing the place.
  thumbs.push(503);
  await panel.getByRole('button', { name: 'Yes' }).focus();
  await page.keyboard.press('Enter');
  await expect(panel.locator('.ask-rate')).toContainText('That didn’t send');
  await expect(panel.getByRole('button', { name: 'Yes' })).toBeFocused();
  await hears('That didn’t send. Try again?');
  await page.keyboard.press('Enter');
  await expect(panel.locator('.ask-rate span')).toHaveText('Thanks for saying.');
  await expect(panel.locator('.ask-rate span')).toBeFocused();
  await expect(panel.getByRole('button', { name: 'Yes' })).toHaveCount(0);
  assert.deepEqual(rated, [{ id: 'answer-1', helpful: true }, { id: 'answer-1', helpful: true }]);

  await hears('Thanks for saying.');

  await box.fill('slow');
  await box.press('Enter');
  await expect(panel.getByText('word3 ')).toBeVisible();
  assert.deepEqual(asked[1].history, [{ role: 'user', content: 'How do I debounce a search box?' }, { role: 'assistant', content: ANSWER.join('') }]);
  assert.equal(asked[1].chat, chat);
  await panel.getByRole('button', { name: 'Stop' }).click();
  await expect.poll(() => left).toEqual(['slow']);
  await expect(panel.getByRole('button', { name: 'Ask', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Yes' })).toHaveCount(0);
  await hears('Looking in the docs', 'Answer stopped');
  // The same when it is stopped before the first word.
  await box.fill('never');
  await box.press('Enter');
  await hears('Looking in the docs');
  await panel.getByRole('button', { name: 'Stop' }).click();
  await expect(panel.getByText('Stopped before there was an answer.')).toBeVisible();
  await hears('Answer stopped');
  await expect.poll(() => left).toEqual(['slow', 'never']);
  console.log('PASS: thumbs, a follow-up with the chat so far, and Stop, which ends the request');

  for (const [question, said] of [['off', 'The docs assistant is turned off.'], ['odd', 'The answer failed. Try again.'], ['break', 'The answer failed. Try again.']]) {
    await box.fill(question);
    await box.press('Enter');
    await expect(panel.locator('[data-hl-part=error]')).toHaveText(said);
    await hears('Looking in the docs', said);
  }
  assert.ok(asked.every(({ history }) => history.length <= 4));
  console.log('PASS: a failure is explained, in the server’s words when they are meant for people');

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(start).toBeFocused();
  await start.click();
  await expect(panel.locator('.ask-messages').getByText('300 is the wait')).toBeVisible();
  await panel.getByRole('link', { name: 'useDebounce' }).click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('useDebounce');
  await start.click();
  await box.fill('a draft');
  await panel.getByRole('button', { name: 'Start over' }).click();
  await expect(box).toHaveValue('');
  await box.fill('again');
  await box.press('Enter');
  await expect.poll(() => asked.at(-1)).toMatchObject({ page: 'useDebounce', history: [] });
  assert.notEqual(asked.at(-1).chat, chat);
  // A question can't be sent while an answer is arriving, so the next part waits for this one.
  await expect(panel.getByRole('button', { name: 'Yes' })).toBeVisible();
  await page.evaluate(() => { window.told = []; });
  await page.keyboard.press('Escape');
  console.log('PASS: Escape, focus, a chat that is still there when reopened, links and Start over');

  await page.keyboard.press('/');
  await page.getByRole('combobox', { name: /Search guides/ }).fill('zzz calendar');
  await page.getByRole('button', { name: 'Ask the docs instead' }).click();
  await expect(box).toHaveValue('zzz calendar');
  // A search can be longer than a question may be.
  await page.keyboard.press('Escape');
  await page.keyboard.press('/');
  await page.getByRole('combobox', { name: /Search guides/ }).fill('z'.repeat(1001));
  await page.getByRole('button', { name: 'Ask the docs instead' }).click();
  const before = asked.length;
  await expect(panel.locator('.ask-wrong').getByText('That is 1,001 characters. The most is 1,000')).toBeVisible();
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await box.press('Enter');
  await hears('That is 1,001 characters. The most is 1,000, so shorten it first.');
  await expect(box).toBeFocused();
  assert.equal(asked.length, before);
  await box.fill('z'.repeat(1000));
  await expect(box).not.toHaveAttribute('aria-invalid', 'true');
  await box.press('Enter');
  await expect.poll(() => asked.length).toBe(before + 1);
  assert.deepEqual(errors, []);
  console.log('PASS: a search that finds nothing can be asked instead, once it is short enough');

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
