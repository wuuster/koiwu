// One question, answered by a model that looks things up in the docs until it can answer. This loop is the agent.
import type Anthropic from '@anthropic-ai/sdk';
import { callTool, TOOLS } from '../../react-hooklink-ai/src/mcp/tools';
import type { SitePage } from './pages';
import { isNotCovered, systemPrompt } from './prompt';

export const MODEL = 'claude-haiku-5-5';
/** The most lookups for one question. */
export const MAX_LOOKUPS = 4;
const MAX_TOKENS = 1500;
/** Dollars per million tokens, from https://platform.claude.com/docs/en/about-claude/pricing (December 2026). */
const PRICE = { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 };

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}
export interface Question {
  question: string;
  /** The earlier messages of this chat, oldest first. */
  history?: Turn[];
  /** The route of the page the visitor is on. */
  page?: string;
}
export interface Answer {
  text: string;
  /** Whether the docs had it. */
  answered: boolean;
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
  (question: Question, onText: (piece: string) => void, options?: { signal?: AbortSignal; onUsage?: (costUsd: number) => void }): Promise<Answer>;
}

const NAMES = new Set(['find_hook', 'get_page']);
const tools: Anthropic.Tool[] = TOOLS.filter((tool) => NAMES.has(tool.name)).map(({ name, description, inputSchema }) => ({
  name,
  description,
  input_schema: inputSchema as Anthropic.Tool.InputSchema,
}));

export function createAnswerer(client: ModelClient, pages: SitePage[]): Answerer {
  // The same words every time, so the model's cache can hold them.
  const system: Anthropic.TextBlockParam[] = [{ type: 'text', text: systemPrompt(pages), cache_control: { type: 'ephemeral' } }];
  const known = new Map(pages.map((page) => [page.name.toLowerCase(), page.name]));

  return async ({ question, history = [], page }, onText, { signal, onUsage } = {}) => {
    const here = page ? known.get(page.toLowerCase()) : undefined;
    const messages: Anthropic.MessageParam[] = [
      ...history.map(({ role, content }) => ({ role, content })),
      { role: 'user', content: here ? `(I am on the page "${here}".)\n\n${question}` : question },
    ];
    const read = new Set<string>();
    let text = '';
    let lookups = 0;
    const used = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };
    const say = (piece: string) => {
      text += piece;
      onText(piece);
    };

    for (;;) {
      signal?.throwIfAborted();
      // Before the first lookup, words are held back: they may be "Let me check", which no one needs to read.
      const live = lookups > 0;
      let held = '';
      const stream = client.messages.stream(
        {
          model: MODEL,
          max_tokens: MAX_TOKENS,
          output_config: { effort: 'low' },
          system,
          tools,
          tool_choice: { type: lookups < MAX_LOOKUPS ? 'auto' : 'none' },
          messages,
        },
        { signal },
      );
      stream.on('text', (piece) => (live ? say(piece) : (held += piece)));
      const reply = await stream.finalMessage();

      const { usage } = reply;
      const spent = { input: usage.input_tokens, cacheWrite: usage.cache_creation_input_tokens ?? 0, cacheRead: usage.cache_read_input_tokens ?? 0, output: usage.output_tokens };
      for (const key of Object.keys(used) as Array<keyof typeof used>) used[key] += spent[key];
      onUsage?.(cost(spent));

      const calls = reply.content.filter((block): block is Anthropic.ToolUseBlock => block.type === 'tool_use');
      if (reply.stop_reason === 'tool_use' && calls.length) {
        if (live && text && !text.endsWith('\n')) say('\n\n');
        // The whole reply goes back, thinking included, as the API asks.
        messages.push({ role: 'assistant', content: reply.content });
        messages.push({ role: 'user', content: calls.map((call) => result(call)) });
        continue;
      }

      if (!live && held) say(held);
      if (reply.stop_reason === 'refusal') say(text ? '\n\nThe model stopped here.' : 'I can’t help with that question.');
      else if (reply.stop_reason === 'max_tokens') say('\n\n(Cut short. Try a narrower question.)');
      else if (!text.trim()) say('I couldn’t put an answer together. Try asking it another way.');
      return {
        text,
        // A follow-up can be answered from pages read earlier in the chat.
        answered: reply.stop_reason === 'end_turn' && (read.size > 0 || history.length > 0) && !isNotCovered(text),
        pages: [...read],
        lookups,
        tokensIn: used.input + used.cacheWrite + used.cacheRead,
        tokensOut: used.output,
        costUsd: cost(used),
      };
    }

    function result(call: Anthropic.ToolUseBlock): Anthropic.ToolResultBlockParam {
      const reply = (content: string, isError = false) => ({ type: 'tool_result' as const, tool_use_id: call.id, content, ...(isError ? { is_error: true } : {}) });
      // One reply can ask for several lookups at once, so the limit is checked for each.
      if (lookups >= MAX_LOOKUPS) return reply('No lookups are left. Answer from what you have read.', true);
      lookups += 1;
      if (!NAMES.has(call.name)) return reply(`There is no tool "${call.name}".`, true);
      const { text: found, isError } = callTool('', call.name, (call.input ?? {}) as Record<string, unknown>, () => pages);
      for (const one of pages) if (found.includes(`${one.version}, ${one.url})`) || found.includes(` ${one.url} -->`)) read.add(one.name);
      return reply(found, isError);
    }
  };
}

const cost = (tokens: Record<keyof typeof PRICE, number>) =>
  (Object.keys(PRICE) as Array<keyof typeof PRICE>).reduce((sum, key) => sum + (tokens[key] * PRICE[key]) / 1e6, 0);
