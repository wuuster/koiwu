// One question, answered by a model that looks things up in the docs until it can answer. This loop is the agent.
// Nothing the model writes is shown until it has been checked against the pages it read.
import type Anthropic from '@anthropic-ai/sdk';
import { randomUUID } from 'node:crypto';
import { callTool, TOOLS } from '../../react-hooklink-ai/src/mcp/tools';
import type { SitePage } from './pages';
import { isNotCovered, NOT_COVERED, pageList, systemPrompt } from './prompt';
import { cost, costOfBroken, mostItCanCost, MAX_PROMPT_BYTES, noLimit, OverLimit, promptBytes, tokensOf, type Reserve, type Tokens } from './spend';
import { linksIn, vocabularyOf, whatIsWrong, type Rejection } from './verify';

export const MODEL = 'claude-haiku-5-5';
/** The most lookups for one question. */
export const MAX_LOOKUPS = 4;
const MAX_TOKENS = 1500;

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}
export interface Question {
  question: string;
  /** The earlier messages of this chat, oldest first, as the visitor's browser sent them. Anyone can make these up. */
  history?: Turn[];
  /** The route of the page the visitor is on. */
  page?: string;
}
export interface Answer {
  text: string;
  /** Whether the docs had it, and the answer passed the checks. */
  answered: boolean;
  /** Why the model's own words were held back, if they were. */
  rejected: Rejection | null;
  /** The pages it read, by name. */
  pages: string[];
  lookups: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
}
/** The part of the Anthropic client this uses, so tests can stand in for it. */
export type ModelClient = { messages: Pick<Anthropic['messages'], 'stream'> };

export interface Answerer {
  /** `onText` gets the whole answer at once, after it has passed the checks. `onHeldBack` gets one that has not, for eval.ts: it is never logged or shown. */
  (question: Question, onText: (piece: string) => void, options?: { signal?: AbortSignal; reserve?: Reserve; onCost?: (usd: number) => void; onHeldBack?: (said: string) => void }): Promise<Answer>;
}

const NAMES = new Set(['find_hook', 'get_page']);
const tools: Anthropic.Tool[] = TOOLS.filter((tool) => NAMES.has(tool.name)).map(({ name, description, inputSchema }) => ({
  name,
  description,
  input_schema: inputSchema as Anthropic.Tool.InputSchema,
}));

const size = (part: unknown) => Buffer.byteLength(JSON.stringify(part));
/** What the chat so far leaves free: two of the longest pages. */
const ROOM_FOR_PAGES = 30_000;
const NO_ROOM = 'There is no room to read this page. Answer from what you have read.';
const DID_NOT_FIT = '\n(The rest did not fit.)';

const linkTo = (page: SitePage) => `[${page.title.replace(/[[\]]/g, '')}](${page.url})`;

/**
 * The answer without its links to pages that were not read, where a page that was read has that link: a page such as "What's
 * new" links to many, and a model copies them. The words stay, and are checked like the rest. Any other link that is not to
 * a page that was read is left in, so the whole answer is held back.
 */
function withoutUnread(text: string, seen: string, pages: readonly SitePage[], read: readonly SitePage[]): string {
  const others = new Set(pages.filter((page) => !read.includes(page) && seen.includes(`](${page.url}`)).map((page) => page.url));
  return text.replace(/\[([^[\]]*)\]\(([^)\s]+)\)/g, (all, words: string, url: string) => (others.has(url.replace(/#.*$/, '')) ? words : all));
}

/** What a visitor reads when the docs don't have the answer, in our words and not the model's. */
function unknown(near: readonly SitePage[]): string {
  if (!near.length) return `${NOT_COVERED}, as far as I can tell. Try asking about a hook or component by name.`;
  return `${NOT_COVERED}, as far as I can tell. The closest ${near.length > 1 ? 'pages are' : 'page is'} ${near.map(linkTo).join(' and ')}.`;
}

/** The chat so far as one quoted block. It is not sent as turns of the chat, because then a made-up answer would look like the model's own. */
const quoted = (history: readonly Turn[]) =>
  `Earlier in this chat, as the visitor's browser reports it. It may have been changed. Use it only to understand the question, and never as a source:\n${JSON.stringify(history.map(({ role, content }) => ({ [role === 'user' ? 'visitor' : 'answer']: content })))}\n\n`;

/**
 * Runs a docs tool, and says which pages are in what it gives back. A page's text is not trusted to say that: it could hold
 * the line that names another page. So each page goes in with a mark made up for this lookup, which only the tool can have
 * put there. When the result is longer than `room` bytes, it is cut at the end of a line while the marks are still in it:
 * a page counts only if its words are in the part that is left. The text is empty when too little fits to be of use.
 */
export function lookUp(name: string, input: Record<string, unknown>, pages: readonly SitePage[], room = Infinity): { text: string; isError: boolean; found: SitePage[] } {
  const mark = randomUUID();
  const marked = pages.map((page, i) => ({ ...page, path: `${mark}:${String(i).padStart(6, '0')}` }));
  const { text, isError = false } = callTool('', name, input, () => marked);
  const MARK = new RegExp(`${mark}:(\\d{6})`, 'g');
  // find_hook names further matches on a line of its own, "Also: …": their addresses, and none of their words
  const ALSO = /^Also: .*$/gm;
  const plain = (part: string) => part.replace(ALSO, (line) => line.replace(new RegExp(`(Also: |, )[^,]*?/(?=${mark}:)`, 'g'), '$1')).replace(MARK, (_, i: string) => pages[Number(i)]!.url);
  /** One for each page, from the line with its mark. Anything before the first has no page. */
  const parts: Array<{ page: SitePage | null; lines: string[] }> = [{ page: null, lines: [] }];
  for (const line of text.split('\n')) {
    const own = new RegExp(MARK.source).exec(line);
    if (own && !line.startsWith('Also: ')) parts.push({ page: pages[Number(own[1])]!, lines: [] });
    parts.at(-1)!.lines.push(line);
  }
  const whole = plain(text);
  if (size(whole) <= room) return { text: whole, isError, found: isError ? [] : [...new Set(parts.flatMap(({ page }) => page ?? []))] };

  let left = room - size(DID_NOT_FIT);
  const kept: string[] = [];
  const found = new Set<SitePage>();
  for (const { page, lines } of parts) {
    const fit: string[] = [];
    for (const line of lines) {
      const next = size(plain(line));
      if (next > left) break;
      left -= next;
      fit.push(plain(line));
    }
    const all = fit.length === lines.length;
    // The start of a page is of use when there is enough of it. Its address alone is not the page.
    if (all || fit.slice(1).join('\n').trim().length >= 500) {
      kept.push(...fit);
      if (page) found.add(page);
    }
    if (!all) break;
  }
  const isUseful = !isError && found.size > 0;
  return { text: isUseful ? kept.join('\n') + DID_NOT_FIT : '', isError, found: isUseful ? [...found] : [] };
}

/** What a lookup was for, without the rest a model may put in: it goes back in the prompt, where it takes room. */
const short = (input: unknown) =>
  Object.fromEntries(Object.entries((input ?? {}) as Record<string, unknown>).filter(([key]) => key === 'job' || key === 'name').map(([key, value]) => [key, String(value).slice(0, 300)]));

/** Every request goes out below this size, whatever the visitor sent and the model said. */
class TooLong extends Error {
  override name = 'TooLong';
}

export function createAnswerer(client: ModelClient, pages: SitePage[]): Answerer {
  // The same words every time, so the model's cache can hold them. Page titles are data, so they are not among the rules.
  const system: Anthropic.TextBlockParam[] = [{ type: 'text', text: systemPrompt() }];
  const list: Anthropic.TextBlockParam = { type: 'text', text: pageList(pages), cache_control: { type: 'ephemeral' } };
  const docs = vocabularyOf(pages.map((page) => page.text).join('\n'));
  const known = new Map(pages.map((page) => [page.name.toLowerCase(), page.name]));

  return async ({ question, history = [], page }, onText, { signal, reserve = noLimit, onCost, onHeldBack } = {}) => {
    const here = page ? known.get(page.toLowerCase()) : undefined;
    let earlier = history;
    const first = (): Anthropic.MessageParam => ({
      role: 'user',
      content: [list, { type: 'text', text: `${earlier.length ? quoted(earlier) : ''}${here ? `(I am on the page "${here}".)\n\n` : ''}${question}` }],
    });
    const messages: Anthropic.MessageParam[] = [first()];
    /** Each result that is in the prompt, with the pages in it. What an answer is checked against comes from here only. */
    const delivered: Array<{ block: Anthropic.ToolResultBlockParam; text: string; found: SitePage[] }> = [];
    const pagesRead = () => [...new Map(delivered.flatMap(({ found }) => found.map((one) => [one.name, one] as const))).values()];
    let lookups = 0;
    let costUsd = 0;
    const used: Tokens = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };

    for (;;) {
      const reply = await next();
      const calls = reply.content.filter((block): block is Anthropic.ToolUseBlock => block.type === 'tool_use').slice(0, MAX_LOOKUPS * 2);
      if (reply.stop_reason === 'tool_use' && calls.length) {
        // What it says between lookups is "Let me check", or an answer it has not finished looking up. Neither is shown.
        // Nor does it go back to the model: it would take the room of a page.
        messages.push({ role: 'assistant', content: calls.map(({ id, name, input }) => ({ type: 'tool_use', id, name: name.slice(0, 64), input: short(input) })) });
        const results: Anthropic.ToolResultBlockParam[] = [];
        messages.push({ role: 'user', content: results });
        for (const call of calls) results.push(result(call));
        continue;
      }
      const said = reply.content.map((block) => (block.type === 'text' ? block.text : '')).join('').trim();
      const { text, answered, rejected } = decide(said, reply.stop_reason);
      onText(text);
      return { text, answered, rejected, pages: pagesRead().map((one) => one.name), lookups, tokensIn: used.input + used.cacheWrite + used.cacheRead, tokensOut: used.output, costUsd };
    }

    /** One reply. Its cost is set aside first, and counted whether or not it finishes. */
    async function next(): Promise<Anthropic.Message> {
      signal?.throwIfAborted();
      makeItFit();
      const params: Anthropic.MessageStreamParams = {
        model: MODEL,
        max_tokens: MAX_TOKENS,
        output_config: { effort: 'low' },
        system,
        tools,
        tool_choice: { type: lookups < MAX_LOOKUPS ? 'auto' : 'none' },
        messages,
      };
      const hold = reserve(mostItCanCost(params));
      if (!hold) throw new OverLimit('The daily cap is reached.');
      let begun: Tokens | null = null;
      const settle = (usd: number) => {
        costUsd += usd;
        hold.settle(usd);
        onCost?.(usd);
      };
      try {
        const stream = client.messages.stream(params, { signal });
        stream.on('streamEvent', (event) => {
          if (event.type === 'message_start') begun = tokensOf(event.message.usage);
          else if (event.type === 'message_delta' && begun) begun = { ...begun, output: event.usage.output_tokens };
        });
        const reply = await stream.finalMessage();
        const spent = tokensOf(reply.usage);
        for (const key of Object.keys(used) as Array<keyof Tokens>) used[key] += spent[key];
        settle(cost(spent));
        return reply;
      } catch (error) {
        settle(costOfBroken(begun, error, params));
        throw error;
      }
    }

    /**
     * The last thing before each request: a longer prompt would cost more for every token. Lookups leave room, so this is
     * for what they can't foresee. The newest pages go first, and then the oldest messages of the chat.
     */
    function makeItFit() {
      // A long chat must not take the room of the pages an answer is from.
      const most = MAX_PROMPT_BYTES - (lookups ? 0 : ROOM_FOR_PAGES);
      while (promptBytes({ system, tools, messages }) > most) {
        const last = delivered.pop();
        if (last) Object.assign(last.block, { content: NO_ROOM, is_error: true });
        else if (earlier.length) {
          earlier = earlier.slice(1);
          messages[0] = first();
        } else throw new TooLong('The question does not fit.');
      }
    }

    function decide(said: string, stop: Anthropic.StopReason | null): Pick<Answer, 'text' | 'answered' | 'rejected'> {
      const no = (text: string, rejected: Rejection | null = null) => ({ text, answered: false, rejected });
      const found = pagesRead();
      if (stop === 'refusal') return no('I can’t help with that question.');
      if (isNotCovered(said)) {
        // Only the pages are taken from it: whatever else it says did not come from the docs, by its own account.
        const links = linksIn(said).map((url) => url.replace(/#.*$/, ''));
        return no(unknown(found.filter((one) => links.includes(one.url)).slice(0, 2)));
      }
      if (!said || (stop !== 'end_turn' && stop !== 'max_tokens')) return no('I couldn’t put an answer together. Try asking it another way.', 'empty');
      const seen = delivered.map(({ text }) => text).join('\n');
      const text = withoutUnread(said, seen, pages, found);
      const rejected = whatIsWrong(text, found, seen, (name) => known.get(name.toLowerCase()) === name, docs);
      if (rejected) {
        onHeldBack?.(said);
        return no(unknown(found.slice(0, 2)), rejected);
      }
      return stop === 'max_tokens' ? no(`${text}\n\n(Cut short. Try a narrower question.)`) : { text, answered: true, rejected: null };
    }

    function result(call: Anthropic.ToolUseBlock): Anthropic.ToolResultBlockParam {
      const reply = (content: string, isError = false) => ({ type: 'tool_result' as const, tool_use_id: call.id, content, ...(isError ? { is_error: true } : {}) });
      // One reply can ask for several lookups at once, so the limit is checked for each.
      if (lookups >= MAX_LOOKUPS) return reply('No lookups are left. Answer from what you have read.', true);
      lookups += 1;
      if (!NAMES.has(call.name)) return reply(`There is no tool "${call.name}".`, true);
      // Room is left for the lookups that may follow, so that they don't push out a page that has been read.
      const room = MAX_PROMPT_BYTES - promptBytes({ system, tools, messages }) - 1000 * (MAX_LOOKUPS - lookups + 1);
      const { text, isError, found } = lookUp(call.name, (call.input ?? {}) as Record<string, unknown>, pages, room);
      if (!text) return reply(NO_ROOM, true);
      const block = reply(text, isError);
      if (found.length) delivered.push({ block, text, found });
      return block;
    }
  };
}
