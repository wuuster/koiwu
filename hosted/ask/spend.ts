// What a reply can cost, worked out before it is asked for, and what it did cost, also when it breaks off half way.
import type Anthropic from '@anthropic-ai/sdk';

/**
 * Dollars per million tokens for Claude Haiku 5.5, from https://platform.claude.com/docs/en/about-claude/pricing
 * (December 2026). A prompt of more than 100,000 tokens, cached ones included, pays the higher prices for all of its
 * tokens and for the reply.
 */
export const LONG_PROMPT = 100_000;
const PRICE = { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 };
const LONG_PRICE: typeof PRICE = { input: 0.5, cacheWrite: 0.625, cacheRead: 0.05, output: 2.5 };
export type Tokens = Record<keyof typeof PRICE, number>;

export function cost(tokens: Tokens): number {
  const price = tokens.input + tokens.cacheWrite + tokens.cacheRead > LONG_PROMPT ? LONG_PRICE : PRICE;
  return (Object.keys(price) as Array<keyof Tokens>).reduce((sum, key) => sum + (tokens[key] * price[key]) / 1e6, 0);
}

/** Money set aside for one reply. `settle` is called once, with what the reply cost. */
export interface Hold {
  settle(usd: number): void;
}
/** Sets money aside before a model call, or gives null when there is not enough left. */
export type Reserve = (usd: number) => Hold | null;
export const noLimit: Reserve = () => ({ settle() {} });

/** There was not enough left of the day's money for another reply. */
export class OverLimit extends Error {
  override name = 'OverLimit';
}

/**
 * Tokens the API adds to a request that are not in its text. The pricing page gives 286 for the instructions for using
 * tools with this model. The rest is room for the marks around each message.
 */
export const HIDDEN_TOKENS = 2000;

type Prompt = Pick<Anthropic.MessageStreamParams, 'system' | 'tools' | 'messages'>;
/** A token is never less than a byte, so this is more than the prompt's tokens can be. */
export const promptBytes = ({ system, tools, messages }: Prompt) => Buffer.byteLength(JSON.stringify({ system, tools, messages }));

/** Lookups stop adding text here, so a prompt stays below the size where the prices go up, however it is counted. */
export const MAX_PROMPT_BYTES = LONG_PROMPT - HIDDEN_TOKENS - 1000;

/** The most a request can cost: all of it is written to the cache, which costs most, and the reply is as long as it may be. */
export const mostItCanCost = (params: Anthropic.MessageStreamParams) => cost({ input: 0, cacheWrite: promptBytes(params) + HIDDEN_TOKENS, cacheRead: 0, output: params.max_tokens });

export const tokensOf = (usage: Pick<Anthropic.Usage, 'input_tokens' | 'output_tokens' | 'cache_creation_input_tokens' | 'cache_read_input_tokens'>): Tokens => ({
  input: usage.input_tokens,
  cacheWrite: usage.cache_creation_input_tokens ?? 0,
  cacheRead: usage.cache_read_input_tokens ?? 0,
  output: usage.output_tokens,
});

/**
 * What to count for a reply that did not finish. Once it has begun, its input is known, and the output is taken to be as
 * long as it may be, because how much was written after the connection broke is not. Before that, only a request the API
 * turned down is known to be free.
 */
export function costOfBroken(begun: Tokens | null, error: unknown, params: Anthropic.MessageStreamParams): number {
  if (begun) return cost({ ...begun, output: Math.max(begun.output, params.max_tokens) });
  const { status } = error as { status?: unknown };
  const turnedDown = typeof status === 'number' && ((status >= 400 && status < 500 && status !== 408 && status !== 499) || status === 529);
  return turnedDown ? 0 : mostItCanCost(params);
}
