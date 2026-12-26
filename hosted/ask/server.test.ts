import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APIConnectionError, APIConnectionTimeoutError, APIError } from '@anthropic-ai/sdk';
import { build } from 'esbuild';
import { afterEach, beforeAll, afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnswerer } from './answer';
import { failure } from './failure';
import { openLog, redact, type QuestionLog } from './log';
import { groupByQuestion, since } from './report';
import { backUp, cleanAll, cleanBackups } from './retention';
import { createAskServer, MAX_BODY, MAX_QUESTION } from './server';
import { readSettings, type Settings } from './settings';
import { GOOD, PAGES, scripted, type Step } from './testing';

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
  it('gives the answer and its id, and saves it', async () => {
    const { post } = await start([LOOK, { text: [GOOD] }]);
    const response = await post(good);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(response.headers.get('access-control-allow-origin')).toBe(SITE);
    expect(response.headers.get('access-control-expose-headers')).toBe('X-Answer-Id');
    expect(response.headers.get('x-accel-buffering')).toBe('no');
    expect(await response.text()).toBe(GOOD);
    const [row] = log.list();
    expect(row).toMatchObject({ id: response.headers.get('x-answer-id'), chat: 'chat-0001', question: good.question, answer: GOOD, answered: true, askedFrom: 'useDebounce', pages: ['useDebounce'], botGuess: false, helpful: null, error: null, rejected: null, tokensIn: 10_000 });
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
    const { post, requests } = await start([LOOK, { text: [GOOD] }]);
    const history = [{ role: 'user', content: 'How?' }, { role: 'assistant', content: 'useDebounce.' }];
    expect((await post({ ...good, question: 'And the delay?', history })).status).toBe(200);
    // As words the browser sent, not as turns the model is told it wrote.
    expect(requests[0]!.messages).toHaveLength(1);
    expect(JSON.stringify(requests[0]!.messages)).toContain('And the delay?');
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
    const { post } = await start([LOOK, { text: [GOOD] }, LOOK, { text: [GOOD] }], { dailyCapUsd: 0.0025, log: false });
    expect(await (await post(good)).text()).toBe(GOOD);
    const spent = log.spentToday();
    expect(spent).toBeGreaterThan(0);
    log.reserve(0.0024 - spent, null)!.settle(0.0024 - spent);
    const capped = await post(good);
    expect(capped.status).toBe(503);
    expect(await capped.text()).toContain('limit for today');
    clock = new Date('2026-12-29T00:00:01Z');
    expect(await (await post(good)).text()).toBe(GOOD);
    expect(log.list({ bots: true })).toHaveLength(0);
  });

  it('never passes the cap, however many ask at the same moment', async () => {
    const cap = 0.004;
    let go = () => {};
    const wait = new Promise<void>((done) => (go = done));
    const { post, requests } = await start(Array.from({ length: 10 }, () => ({ wait, text: ['x'] })), { dailyCapUsd: cap });
    const all = Array.from({ length: 10 }, (_, i) => post({ ...good, chat: `chat-000${i}` }));
    await vi.waitFor(() => expect(requests.length).toBeGreaterThan(0));
    await new Promise((done) => setTimeout(done, 100));
    // Money is set aside before a call, so while they are all waiting the cap already holds.
    expect(log.spentToday()).toBeLessThanOrEqual(cap);
    go();
    const statuses = (await Promise.all(all)).map(({ status }) => status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(requests.length);
    expect(statuses).toContain(503);
    expect(log.spentToday()).toBeLessThanOrEqual(cap);
  });

  it('has no cap unless one is set', async () => {
    log.reserve(500, null)!.settle(500);
    const { post } = await start([LOOK, { text: [GOOD] }]);
    expect((await post(good)).status).toBe(200);
  });

  it('gives a clear failure when the model fails, and counts what it cost', async () => {
    const { post } = await start([LOOK, { fail: Object.assign(new Error('Your credit balance is too low'), { status: 400 }) }]);
    const response = await post(good);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('credit');
    expect(log.list()[0]).toMatchObject({ answered: false, answer: '', error: 'model error 400' });
    expect(log.spentToday()).toBeGreaterThan(0);
  });

  it('never repeats an error message, in the log or in its output, which could hold an address, a key or the question', async () => {
    const secrets = ['test@example.com', 'sk-ant-api03-secret', 'How do I debounce?'];
    const message = secrets.join(' ');
    const errors = () => [new Error(message), Object.assign(new Error(message), { status: 400, type: message, name: message }), Object.assign(new Error(message), { status: message })];
    for (const keep of [true, false]) {
      const { post } = await start(errors().map((fail) => ({ fail })), { log: keep });
      for (const _ of errors()) expect((await post(good)).status).toBe(503);
      await close();
    }
    vi.spyOn(log, 'add').mockImplementation(() => { throw Object.assign(new Error(message), { errcode: 13 }); });
    const { post } = await start([LOOK, { text: [GOOD] }]);
    expect((await post(good)).status).toBe(200);
    const printed = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(printed).toContain('model error 400');
    expect(printed).toContain('database error 13');
    const saved = log.list({ bots: true });
    expect(saved).toHaveLength(3);
    for (const secret of secrets) {
      expect(printed).not.toContain(secret);
      expect(JSON.stringify(saved.map((row) => ({ ...row, question: '' })))).not.toContain(secret);
    }
  });

  it('saves why an answer was held back', async () => {
    const { post } = await start([{ text: ['Whisk two eggs.'] }]);
    expect(await (await post(good)).text()).not.toContain('eggs');
    expect(log.list()[0]).toMatchObject({ answered: false, rejected: 'no lookup', error: null });
    expect(JSON.stringify(log.list())).not.toContain('eggs');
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
    const { post } = await start([LOOK, { text: [GOOD] }]);
    vi.spyOn(log, 'add').mockImplementation(() => { throw new Error('disk full'); });
    expect(await (await post(good)).text()).toBe(GOOD);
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
    for (const env of [{ ASK_LOG_DAYS: '91' }, { ASK_LOG_DAYS: '9999' }, { ASK_DAILY_CAP_USD: '0.01' }, { ASK_ENABLED: 'yes' }, { ASK_DAILY_CAP_USD: '$2' }, { ASK_DAILY_CAP_USD: '0' }, { ASK_DAILY_CAP_USD: '-1' }, { ASK_LOG: '1' }, { ASK_LOG_DAYS: '0' }, { ASK_LOG_DAYS: 'forever' }]) {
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
    // It runs every hour, so what would turn 90 days old before the next run goes now.
    clock = new Date('2027-03-28T13:02:00Z');
    log.add({ ...entry, id: 'new' });
    expect(log.cleanUp(90)).toBe(0);
    clock = new Date('2027-03-28T13:04:00Z');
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

describe('the money set aside', () => {
  const other = () => openLog(join(dir, 'questions.db'), () => clock);

  it('is counted by every process that has the database open', () => {
    const second = other();
    const holds = Array.from({ length: 10 }, (_, i) => (i % 2 ? log : second).reserve(0.03, 0.1));
    expect(holds.filter(Boolean)).toHaveLength(3);
    holds[0]!.settle(0.01);
    expect(log.spentToday()).toBeCloseTo(0.07, 10);
    expect(second.reserve(0.03, 0.1)).not.toBeNull();
    second.close();
  });

  it('stays counted after a crash, and is settled only once', () => {
    log.reserve(0.09, 0.1);
    const restarted = other();
    expect(restarted.reserve(0.03, 0.1)).toBeNull();
    const hold = restarted.reserve(0.005, 0.1)!;
    hold.settle(0.001);
    hold.settle(0.001);
    expect(restarted.spentToday()).toBeCloseTo(0.091, 10);
    restarted.close();
  });

  it('belongs to the UTC day it was asked for', () => {
    clock = new Date('2026-12-28T23:59:59Z');
    const late = log.reserve(0.05, 0.1)!;
    clock = new Date('2026-12-29T00:00:01Z');
    expect(log.spentToday()).toBe(0);
    late.settle(0.02);
    expect(log.spentToday()).toBe(0);
    clock = new Date('2026-12-28T23:59:59Z');
    expect(log.spentToday()).toBeCloseTo(0.02, 10);
  });

  it('is counted with no cap too', () => {
    expect(log.reserve(5, null)).not.toBeNull();
    expect(log.spentToday()).toBe(5);
  });
});

describe('a failure', () => {
  it('is named from a fixed list', () => {
    const api = (status: number, type: string) => APIError.generate(status, { type: 'error', error: { type, message: 'test@example.com' } }, undefined, new Headers());
    expect(failure(api(529, 'overloaded_error'))).toBe('model error 529 overloaded_error');
    expect(failure(api(400, 'test@example.com'))).toBe('model error 400');
    expect(failure(new APIConnectionTimeoutError())).toBe('model timeout');
    expect(failure(new APIConnectionError({ message: 'test@example.com' }))).toBe('no connection to the model');
    for (const odd of [null, undefined, 'x', { status: 7 }, new TypeError('x')]) expect(failure(odd)).toBe('internal error');
  });
});

describe('how long questions are kept', () => {
  const entry = { id: 'a', chat: 'c', question: 'q', answer: 'a', answered: true, askedFrom: '', pages: [], botGuess: false, tokensIn: 1, tokensOut: 1, costUsd: 0.001, ms: 5 };
  let tool: string;
  beforeAll(async () => {
    tool = mkdtempSync(join(tmpdir(), 'ask-tool-'));
    await build({ entryPoints: [join(import.meta.dirname, 'questions.ts')], outfile: join(tool, 'questions.mjs'), bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'error', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
  });
  afterAll(() => rmSync(tool, { recursive: true }));
  /** The command as cron runs it: on its own, with no chatbot running. */
  const run = (args: string[], env: Record<string, string> = {}) =>
    spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(tool, 'questions.mjs'), ...args], { encoding: 'utf8', env: { PATH: process.env['PATH'], ASK_DB: join(dir, 'questions.db'), ASK_BACKUPS: join(dir, 'copies'), ASK_ENV_FILE: join(dir, 'ask.env'), ...env } });
  const ago = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const copyOf = (date: Date) => `questions-${date.toISOString().slice(0, 10)}.db`;

  it('copies go by their age, not by how many there are', () => {
    const folder = join(dir, 'copies');
    mkdirSync(folder);
    for (const name of ['questions-2026-01-10.db', 'questions-2026-12-14.db', 'questions-2026-12-15.db', 'questions-2026-12-28.db.new', 'questions-2026-13-99.db', 'notes.txt']) writeFileSync(join(folder, name), '');
    cleanBackups(folder, new Date('2026-12-28T23:59:00Z'));
    expect(readdirSync(folder).sort()).toEqual(['notes.txt', 'questions-2026-12-15.db']);
  });

  it('nothing too old is copied, and no copy is made when cleaning fails', () => {
    const folder = join(dir, 'copies');
    mkdirSync(folder);
    log.add({ ...entry, id: 'old' });
    clock = new Date('2027-04-28T00:00:00Z');
    log.add({ ...entry, id: 'new' });
    const copy = openLog(backUp(log, 90, folder, clock));
    expect(copy.list().map((row) => row.id)).toEqual(['new']);
    copy.close();
    // Today's copy can be made again.
    backUp(log, 90, folder, clock);
    writeFileSync(join(folder, 'questions-2026-01-10.db'), '');
    vi.spyOn(log, 'cleanUp').mockImplementation(() => { throw new Error('locked'); });
    const later = new Date('2027-04-29T00:00:00Z');
    expect(() => backUp(log, 90, folder, later)).toThrow('could not all be deleted');
    // Old copies went all the same.
    expect(readdirSync(folder).filter((name) => name.endsWith('.db'))).toEqual(['questions-2027-04-28.db']);
    expect(() => cleanAll(log, 90, folder, later)).toThrow();
  });

  it('is enforced by the scheduled command while the chatbot is stopped, also after missed runs', () => {
    mkdirSync(join(dir, 'copies'));
    clock = ago(100);
    log.add({ ...entry, id: 'old', question: 'a very old question' });
    log.backUp(join(dir, 'copies', copyOf(ago(100))));
    clock = new Date();
    log.add({ ...entry, id: 'new' });
    log.close();
    const { status, stderr } = run(['--clean']);
    expect([status, stderr]).toEqual([0, '']);
    log = openLog(join(dir, 'questions.db'), () => clock);
    expect(log.list().map((row) => row.id)).toEqual(['new']);
    expect(readdirSync(join(dir, 'copies'))).toEqual([]);
    // The words are gone from the files too, not only from what a query shows.
    for (const name of readdirSync(dir).filter((one) => one.startsWith('questions.db'))) expect(readFileSync(join(dir, name)).includes('a very old question')).toBe(false);
    expect(run(['--backup', join(dir, 'copies')]).status).toBe(0);
    expect(readdirSync(join(dir, 'copies'))).toEqual([copyOf(new Date())]);
  });

  it('follows the settings file, and never keeps more than 90 days when that has a mistake', () => {
    clock = ago(40);
    log.add({ ...entry, id: '40 days' });
    clock = ago(95);
    log.add({ ...entry, id: '95 days' });
    writeFileSync(join(dir, 'ask.env'), 'ASK_LOG_DAYS=9999\n');
    const wrong = run(['--clean']);
    expect(wrong.stderr).toContain('90 days are used');
    expect(log.list().map((row) => row.id)).toEqual(['40 days']);
    writeFileSync(join(dir, 'ask.env'), 'ASK_LOG_DAYS=30\n');
    expect(run(['--clean']).status).toBe(0);
    expect(log.list()).toHaveLength(0);
  });

  it('is quiet before there is a log, and fails loudly when it cannot clean', () => {
    mkdirSync(join(dir, 'copies'));
    writeFileSync(join(dir, 'copies', 'questions-2026-01-10.db'), '');
    expect(run(['--clean'], { ASK_DB: join(dir, 'none.db') })).toMatchObject({ status: 0, stderr: '' });
    // Copies go by their age even when the log itself is gone.
    expect(readdirSync(join(dir, 'copies'))).toEqual([]);
    expect(existsSync(join(dir, 'none.db'))).toBe(false);
    writeFileSync(join(dir, 'broken.db'), 'not a database, and test@example.com');
    const broken = run(['--clean'], { ASK_DB: join(dir, 'broken.db') });
    expect(broken.status).not.toBe(0);
  });
});
