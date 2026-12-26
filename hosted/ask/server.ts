// POST /ask streams an answer as plain text, which useTextStream reads. POST /ask/feedback takes a thumbs up or down.
import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Answerer, Turn } from './answer';
import type { QuestionLog } from './log';
import type { Settings } from './settings';

export const MAX_BODY = 32 * 1024;
export const MAX_QUESTION = 1000;
export const MAX_HISTORY = 4;
const MAX_TURN = 6000;
/** Answers being written at once. nginx limits each address; this limits everyone together. */
const MAX_AT_ONCE = 10;
const MAX_MS = 60_000;

export interface AskOptions {
  answer: Answerer;
  log: QuestionLog;
  settings: Settings;
  /** The website, such as https://hooklink.github.io. Other sites' pages are refused. */
  origins: readonly string[];
  /** The routes the site has. Anything else a caller names is not saved. */
  routes: ReadonlySet<string>;
}

interface Asked {
  question: string;
  history: Turn[];
  page: string;
  chat: string;
}

const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{8,64}$/.test(value);

/** The request's body when it is one the endpoint takes, or null. What a caller sends is not trusted to have any shape. */
function asked(body: unknown): Asked | null {
  if (typeof body !== 'object' || body === null) return null;
  const { question, history = [], page = '', chat } = body as Record<string, unknown>;
  if (typeof question !== 'string' || !question.trim() || question.length > MAX_QUESTION) return null;
  if (typeof page !== 'string' || page.length > 100 || !isId(chat)) return null;
  if (!Array.isArray(history) || history.length > MAX_HISTORY || history.length % 2) return null;
  const turns: Turn[] = [];
  for (const [i, turn] of (history as unknown[]).entries()) {
    const { role, content } = (turn ?? {}) as Record<string, unknown>;
    // A chat goes question, answer, question, answer.
    if (role !== (i % 2 ? 'assistant' : 'user') || typeof content !== 'string' || !content.trim() || content.length > MAX_TURN) return null;
    turns.push({ role: i % 2 ? 'assistant' : 'user', content });
  }
  return { question: question.trim(), history: turns, page, chat };
}

function read(req: IncomingMessage): Promise<string | null> {
  return new Promise((done, fail) => {
    const parts: Buffer[] = [];
    let size = 0;
    req.on('data', (part: Buffer) => {
      size += part.length;
      if (size <= MAX_BODY) parts.push(part);
    });
    req.on('end', () => done(size > MAX_BODY ? null : Buffer.concat(parts).toString('utf8')));
    req.on('error', fail);
  });
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** A guess, for the log only: it never changes an answer. */
function looksLikeABot(req: IncomingMessage): boolean {
  const agent = req.headers['user-agent'] ?? '';
  return !agent || /bot|crawl|spider|headless|curl|wget|python|axios|node|go-http|java\//i.test(agent) || !req.headers['accept-language'];
}

export function createAskServer({ answer, log, settings, origins, routes }: AskOptions): Server {
  let busy = 0;
  // The last question of each chat, to spot ones that come faster than a person types.
  const last = new Map<string, number>();

  return createServer((req, res) => {
    void route(req, res).catch(() => {
      if (!res.headersSent) reply(res, 500, 'Something went wrong.');
      else res.destroy();
    });
  });

  async function route(req: IncomingMessage, res: ServerResponse) {
    const path = (req.url ?? '').split('?')[0];
    if (path !== '/ask' && path !== '/ask/feedback') return reply(res, 404, 'Not found.');
    const origin = req.headers.origin;
    if (!origin || !origins.includes(origin)) return reply(res, 403, 'Ask from the Hooklink website.');
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('vary', 'Origin');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' });
      return void res.end();
    }
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST, OPTIONS');
      return reply(res, 405, 'Use POST.');
    }
    const text = await read(req);
    if (text === null) return reply(res, 413, 'That is too long.');
    const body = parse(text);
    return path === '/ask' ? ask(req, res, body) : feedback(res, body);
  }

  function feedback(res: ServerResponse, body: unknown) {
    const { id, helpful } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
    if (!isId(id) || typeof helpful !== 'boolean') return reply(res, 400, 'Send an id and helpful, true or false.');
    if (settings.log) log.rate(id, helpful);
    // The same reply whether or not the id is known, so it can't be used to look for ids.
    res.writeHead(204);
    res.end();
  }

  async function ask(req: IncomingMessage, res: ServerResponse, body: unknown) {
    const given = asked(body);
    if (!given) return reply(res, 400, `Send a question of up to ${MAX_QUESTION} characters.`);
    if (!settings.enabled) return reply(res, 503, 'The docs assistant is turned off.');
    if (settings.dailyCapUsd !== null && log.spentToday() >= settings.dailyCapUsd) return reply(res, 503, 'The docs assistant has reached its limit for today.');
    if (busy >= MAX_AT_ONCE) return reply(res, 503, 'The docs assistant is busy. Try again in a minute.');

    busy += 1;
    const started = Date.now();
    const quick = started - (last.get(given.chat) ?? 0) < 1500;
    last.set(given.chat, started);
    if (last.size > 5000) last.delete(last.keys().next().value!);
    const id = randomUUID();
    const botGuess = quick || looksLikeABot(req);
    const askedFrom = routes.has(given.page) ? given.page : '';
    const save = (entry: Partial<Parameters<QuestionLog['add']>[0]>) => {
      if (!settings.log) return;
      try {
        log.add({ id, chat: given.chat, question: given.question, answer: '', answered: false, askedFrom, pages: [], botGuess, tokensIn: 0, tokensOut: 0, costUsd: 0, ms: Date.now() - started, ...entry });
      } catch (error) {
        // The visitor has the answer already. A full disk must not turn it into a failure.
        console.error('A question could not be saved:', (error as Error).message);
      }
    };

    // Ends the model's work, and its cost, when the visitor presses Stop or leaves.
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(new Error('timeout')), MAX_MS);
    res.on('close', () => stop.abort());
    let sent = '';
    let costUsd = 0;
    const begin = () => {
      if (!res.headersSent) {
        res.writeHead(200, {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          'x-answer-id': id,
          'access-control-expose-headers': 'X-Answer-Id',
          // nginx would otherwise hold the pieces back until there are enough of them.
          'x-accel-buffering': 'no',
        });
      }
    };
    try {
      const result = await answer(
        { question: given.question, history: given.history, page: askedFrom },
        (piece) => {
          sent += piece;
          begin();
          res.write(piece);
        },
        { signal: stop.signal, onUsage: (usd) => { costUsd += usd; log.addSpend(usd); } },
      );
      begin();
      res.end();
      save({ answer: result.text, answered: result.answered, pages: result.pages, tokensIn: result.tokensIn, tokensOut: result.tokensOut, costUsd: result.costUsd });
    } catch (error) {
      const left = stop.signal.aborted && res.destroyed;
      save({ answer: sent, costUsd, error: left ? 'stopped' : describe(error) });
      if (left) return;
      if (!left) console.error('A question failed:', describe(error));
      // Once words have gone out, the only way to say that the answer failed is to break it off.
      if (res.headersSent) res.destroy();
      else reply(res, 503, 'The docs assistant can’t answer right now. Try again later.');
    } finally {
      clearTimeout(timer);
      busy -= 1;
    }
  }
}

/** The kind of failure, without the request in it. An API error's message can be long. */
function describe(error: unknown): string {
  const { status, name, message } = error as { status?: number; name?: string; message?: string };
  return `${status ? `${status} ` : ''}${name ?? 'Error'}: ${(message ?? '').slice(0, 200)}`;
}

function reply(res: ServerResponse, status: number, text: string) {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(text);
}
