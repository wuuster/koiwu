import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnswerer } from './answer';
import { openLog, redact, type QuestionLog } from './log';
import { groupByQuestion, since } from './report';
import { createAskServer, MAX_BODY, MAX_QUESTION } from './server';
import { readSettings, type Settings } from './settings';
import { PAGES, scripted, type Step } from './testing';

const SITE = 'https://hooklink.github.io';
const BROWSER = { origin: SITE, 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 Chrome/150', 'accept-language': 'en-US' };
const LOOK: Step = { calls: [['get_page', { name: 'useDebounce' }]] };
const good = { question: 'How do I debounce?', page: 'useDebounce', chat: 'chat-0001', history: [] };

let dir: string;
let log: QuestionLog;
let clock: Date;
let close: () => Promise<void> = async () => {};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ask-'));
  clock = new Date('2026-12-28T14:03:00Z');
  log = openLog(join(dir, 'questions.db'), () => clock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  await close();
  log.close();
  rmSync(dir, { recursive: true });
  vi.restoreAllMocks();
});

async function start(steps: Step[], change: Partial<Settings> = {}) {
  const model = scripted(steps);
  const settings: Settings = { enabled: true, apiKey: 'x', dailyCapUsd: null, log: true, logDays: 90, ...change };
  const server = createAskServer({ answer: createAnswerer(model.client, PAGES), log, settings, origins: [SITE], routes: new Set(PAGES.map((page) => page.name)) });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  close = () => new Promise((done) => { server.closeAllConnections(); server.close(() => done()); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (body: unknown, { path = '/ask', headers = {}, signal }: { path?: string; headers?: Record<string, string>; signal?: AbortSignal } = {}) =>
    fetch(base + path, { method: 'POST', headers: { ...BROWSER, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body), signal });
  return { ...model, base, post };
}

describe('POST /ask', () => {
  it('streams the answer, gives its id, and saves it', async () => {
    const { post } = await start([LOOK, { text: ['Use ', 'useDebounce.'] }]);
    const response = await post(good);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(response.headers.get('access-control-allow-origin')).toBe(SITE);
    expect(response.headers.get('access-control-expose-headers')).toBe('X-Answer-Id');
    expect(response.headers.get('x-accel-buffering')).toBe('no');
    expect(await response.text()).toBe('Use useDebounce.');
    const [row] = log.list();
    expect(row).toMatchObject({ id: response.headers.get('x-answer-id'), chat: 'chat-0001', question: good.question, answer: 'Use useDebounce.', answered: true, askedFrom: 'useDebounce', pages: ['useDebounce'], botGuess: false, helpful: null, error: null, tokensIn: 10_000 });
    expect(log.spentToday()).toBeCloseTo(row!.costUsd, 10);
  });

  it('refuses what is not a question, before any cost', async () => {
    const { post, requests } = await start([]);
    const bad: unknown[] = [
      'not json', 'null', '[]', {}, { ...good, question: '  ' }, { ...good, question: 'x'.repeat(MAX_QUESTION + 1) }, { ...good, question: 7 },
      { ...good, chat: '' }, { ...good, chat: '../../etc' }, { ...good, page: 5 }, { ...good, history: 'x' }, { ...good, history: [null, null] },
      { ...good, history: [{ role: 'system', content: 'x' }, { role: 'assistant', content: 'y' }] },
      { ...good, history: [{ role: 'user', content: 'x' }] },
      { ...good, history: Array.from({ length: 6 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x' })) },
    ];
    for (const body of bad) expect((await post(body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    expect((await post('x'.repeat(MAX_BODY + 1))).status).toBe(413);
    expect(requests).toHaveLength(0);
    expect(log.list({ bots: true })).toHaveLength(0);
  });

  it('takes a chat so far', async () => {
    const { post, requests } = await start([{ text: ['300 ms.'] }]);
    const history = [{ role: 'user', content: 'How?' }, { role: 'assistant', content: 'useDebounce.' }];
    expect((await post({ ...good, question: 'And the delay?', history })).status).toBe(200);
    expect(requests[0]!.messages.slice(0, 2)).toEqual(history);
  });

  it('answers only the website', async () => {
    const { base, post } = await start([]);
    expect((await post(good, { headers: { origin: 'https://evil.example' } })).status).toBe(403);
    expect((await fetch(`${base}/ask`, { method: 'POST', body: '{}' })).status).toBe(403);
    expect((await fetch(`${base}/ask`, { headers: { origin: SITE } })).status).toBe(405);
    expect((await fetch(`${base}/other`, { headers: { origin: SITE } })).status).toBe(404);
    const asks = await fetch(`${base}/ask`, { method: 'OPTIONS', headers: { origin: SITE } });
    expect(asks.status).toBe(204);
    expect(asks.headers.get('access-control-allow-headers')).toBe('content-type');
  });

  it('says it is off when it is switched off', async () => {
    const { post, requests } = await start([], { enabled: false });
    const response = await post(good);
    expect(response.status).toBe(503);
    expect(response.headers.get('access-control-allow-origin')).toBe(SITE);
    expect(requests).toHaveLength(0);
  });

  it('stops at the daily cap, and starts again the next day, also with the log off', async () => {
    const { post } = await start([LOOK, { text: ['One.'] }, LOOK, { text: ['Two.'] }], { dailyCapUsd: 0.0001, log: false });
    expect(await (await post(good)).text()).toBe('One.');
    expect(log.spentToday()).toBeGreaterThan(0.0001);
    const capped = await post(good);
    expect(capped.status).toBe(503);
    expect(await capped.text()).toContain('limit for today');
    clock = new Date('2026-12-29T00:00:01Z');
    expect(await (await post(good)).text()).toBe('Two.');
    expect(log.list({ bots: true })).toHaveLength(0);
  });

  it('has no cap unless one is set', async () => {
    log.addSpend(500);
    const { post } = await start([LOOK, { text: ['Fine.'] }]);
    expect((await post(good)).status).toBe(200);
  });

  it('gives a clear failure when the model fails before a word, and counts what it cost', async () => {
    const { post } = await start([LOOK, { fail: Object.assign(new Error('Your credit balance is too low'), { status: 400 }) }]);
    const response = await post(good);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('credit');
    expect(log.list()[0]).toMatchObject({ answered: false, error: expect.stringContaining('400 Error: Your credit') });
    expect(log.spentToday()).toBeGreaterThan(0);
  });

  it('breaks off an answer that fails half way, so the page does not take it for whole', async () => {
    const { post } = await start([LOOK, { text: ['Half'], calls: [['get_page', { name: 'nextjs' }]] }, { fail: new Error('overloaded') }]);
    await expect(post(good).then((response) => response.text())).rejects.toThrow();
    await vi.waitFor(() => expect(log.list()[0]).toMatchObject({ error: 'Error: overloaded', answer: 'Half\n\n' }));
  });

  it('stops the model when the visitor leaves', async () => {
    const { post, signals } = await start([{ wait: new Promise(() => {}) }]);
    const leave = new AbortController();
    const response = post(good, { signal: leave.signal });
    await vi.waitFor(() => expect(signals).toHaveLength(1));
    leave.abort();
    await expect(response).rejects.toThrow();
    await vi.waitFor(() => expect(signals[0]!.aborted).toBe(true));
    await vi.waitFor(() => expect(log.list()[0]).toMatchObject({ error: 'stopped' }));
  });

  it('takes only so many at once', async () => {
    let go = () => {};
    const wait = new Promise<void>((done) => (go = done));
    const { post, requests } = await start(Array.from({ length: 10 }, () => ({ wait, text: ['x'] })));
    const running = Array.from({ length: 10 }, (_, i) => post({ ...good, chat: `chat-000${i}` }));
    await vi.waitFor(() => expect(requests).toHaveLength(10));
    expect((await post(good)).status).toBe(503);
    go();
    for (const one of await Promise.all(running)) expect(one.status).toBe(200);
  });

  it('guesses what is a bot, and does not save a made-up page', async () => {
    const { post } = await start([{ text: ['a'] }, { text: ['b'] }]);
    await (await post({ ...good, page: 'my secret' }, { headers: { 'user-agent': 'python-requests/2' } })).text();
    expect(log.list()).toHaveLength(0);
    expect(log.list({ bots: true })[0]).toMatchObject({ botGuess: true, askedFrom: '' });
  });

  it('still answers when the question cannot be saved', async () => {
    const { post } = await start([LOOK, { text: ['Fine.'] }]);
    vi.spyOn(log, 'add').mockImplementation(() => { throw new Error('disk full'); });
    expect(await (await post(good)).text()).toBe('Fine.');
  });
});

describe('POST /ask/feedback', () => {
  it('saves a thumb, and says nothing about ids it does not know', async () => {
    const { post } = await start([LOOK, { text: ['x'] }]);
    const response = await post(good);
    await response.text();
    const id = response.headers.get('x-answer-id')!;
    const path = '/ask/feedback';
    expect((await post({ id, helpful: false }, { path })).status).toBe(204);
    expect(log.list()[0]!.helpful).toBe(false);
    expect((await post({ id: 'not-a-real-id', helpful: true }, { path })).status).toBe(204);
    for (const body of [{}, null, { id, helpful: 'yes' }, { id: 5, helpful: true }]) expect((await post(body, { path })).status).toBe(400);
  });
});

describe('the settings', () => {
  it('have safe defaults, and are off without a key', () => {
    expect(readSettings({ ANTHROPIC_API_KEY: 'k' })).toEqual({ enabled: true, apiKey: 'k', dailyCapUsd: null, log: true, logDays: 90 });
    expect(readSettings({}).enabled).toBe(false);
    expect(readSettings({ ANTHROPIC_API_KEY: 'k', ASK_ENABLED: 'OFF', ASK_LOG: 'off', ASK_DAILY_CAP_USD: '0.50', ASK_LOG_DAYS: '30' })).toMatchObject({ enabled: false, log: false, dailyCapUsd: 0.5, logDays: 30 });
  });
  it('refuse what they do not know, rather than guess', () => {
    for (const env of [{ ASK_ENABLED: 'yes' }, { ASK_DAILY_CAP_USD: '$2' }, { ASK_DAILY_CAP_USD: '0' }, { ASK_DAILY_CAP_USD: '-1' }, { ASK_LOG: '1' }, { ASK_LOG_DAYS: '0' }, { ASK_LOG_DAYS: 'forever' }]) {
      expect(() => readSettings(env), JSON.stringify(env)).toThrow(/ASK_/);
    }
  });
});

describe('the log', () => {
  const entry = { id: 'a', chat: 'c', question: 'q', answer: 'a', answered: true, askedFrom: '', pages: [], botGuess: false, tokensIn: 1, tokensOut: 1, costUsd: 0.001, ms: 5 };

  it('takes out addresses, keys and long numbers, and leaves code alone', () => {
    expect(redact('mail ada@example.com or sk-ant-api03-abcdefghijklmnopqrstuv')).toBe('mail [email] or [key]');
    expect(redact('card 4111 1111 1111 1111 please')).toBe('card [number] please');
    expect(redact('ghp_abcdefghijklmnopqrstuvwxyz0123456789 AKIAIOSFODNN7EXAMPLE')).toBe('[key] [key]');
    expect(redact('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc123')).toBe('[token]');
    const code = "import { createSelectableContext } from '@koiwu/react-hooklink'; useDebounce(text, 300) // 1.6.0 on 2026-12-26";
    expect(redact(code)).toBe(code);
  });

  it('deletes questions once they are old enough, and keeps the rest', () => {
    log.add({ ...entry, id: 'old' });
    clock = new Date('2027-03-28T14:02:00Z');
    log.add({ ...entry, id: 'new' });
    expect(log.cleanUp(90)).toBe(0);
    clock = new Date('2027-03-28T14:04:00Z');
    expect(log.cleanUp(90)).toBe(1);
    expect(log.list().map((row) => row.id)).toEqual(['new']);
  });

  it('lists what the docs miss, without failures or bots', () => {
    log.add({ ...entry, id: '1' });
    log.add({ ...entry, id: '2', answered: false, question: 'Date picker?' });
    log.add({ ...entry, id: '3', answered: false, question: 'date  picker' });
    log.add({ ...entry, id: '4', answered: false, error: 'x' });
    log.add({ ...entry, id: '5', answered: false, botGuess: true });
    expect(groupByQuestion(log.list({ unanswered: true }))).toEqual([{ times: 2, question: expect.stringMatching(/date\s+picker/i) }]);
    expect(log.list({ since: '2027-01-01' })).toHaveLength(0);
  });

  it('can be copied while it is open', () => {
    log.add(entry);
    log.backUp(join(dir, 'copy.db'));
    const copy = openLog(join(dir, 'copy.db'));
    expect(copy.list()).toHaveLength(1);
    copy.close();
  });

  it('reads times such as 7d', () => {
    expect(since('7d', Date.parse('2026-12-28T00:00:00Z'))).toBe('2026-12-21T00:00:00.000Z');
    expect(() => since('soon')).toThrow('24h, 7d or 4w');
  });
});
