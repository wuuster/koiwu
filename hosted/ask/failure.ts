// The kind of failure, for the log and the server's own output. An error's message is never used: the API's can repeat the
// question, an email address or part of a key.
import { APIConnectionError, APIConnectionTimeoutError } from '@anthropic-ai/sdk';
import { StillReadable } from './log';
import { OverLimit } from './spend';

/** What the API may say is wrong. Anything else it says is left out. */
const KINDS = new Set(['invalid_request_error', 'authentication_error', 'billing_error', 'permission_error', 'not_found_error', 'rate_limit_error', 'timeout_error', 'api_error', 'overloaded_error']);

export function failure(error: unknown): string {
  if (error instanceof OverLimit) return 'daily cap';
  if (error instanceof APIConnectionTimeoutError) return 'model timeout';
  if (error instanceof APIConnectionError) return 'no connection to the model';
  const { status, type } = (typeof error === 'object' && error !== null ? error : {}) as { status?: unknown; type?: unknown };
  if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 600) return `model error ${status}${typeof type === 'string' && KINDS.has(type) ? ` ${type}` : ''}`;
  return 'internal error';
}

/** SQLite's own code for a failure, such as 13 for a full disk. */
export const databaseFailure = (error: unknown): string => {
  if (error instanceof StillReadable) return 'deleted words are still in the write-ahead log, because something is reading the database';
  const { errcode } = (typeof error === 'object' && error !== null ? error : {}) as { errcode?: unknown };
  return typeof errcode === 'number' ? `database error ${errcode}` : 'database error';
};
