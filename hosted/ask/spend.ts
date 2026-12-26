// What a reply can cost, worked out before it is asked for, and what it did cost, also when it breaks off half way.
import type Anthropic from '@anthropic-ai/sdk';

/** Dollars per million tokens, from https://platform.claude.com/docs/en/about-claude/pricing (December 2026). */
const PRICE = { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 };
export type Tokens = Record<keyof typeof PRICE, number>;

export const cost = (tokens: Tokens) => (Object.keys(PRICE) as Array<keyof Tokens>).reduce((sum, key) => sum + (tokens[key] * PRICE[key]) / 1e6, 0);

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

/** What the API adds to a request that is not in its text, such as the instructions for using tools. */
const HIDDEN_TOKENS = 2000;

/** The most a request can cost: a token is never less than a byte, all of it is written to the cache, and the reply is as long as it may be. */
export function mostItCanCost(params: Anthropic.MessageStreamParams): number {
  const { system, tools, messages, max_tokens } = params;
  const input = Buffer.byteLength(JSON.stringify({ system, tools, messages })) + HIDDEN_TOKENS;
  return cost({ input: 0, cacheWrite: input, cacheRead: 0, output: max_tokens });
}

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
