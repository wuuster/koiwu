// What can be changed without a deploy, from /etc/hooklink/ask.env. A change needs a restart of the hooklink-ask app.
import { resolve } from 'node:path';

export interface Settings {
  /** False when it is switched off, or when there is no API key. */
  enabled: boolean;
  apiKey: string;
  /** The most dollars a day, or null when the cap is switched off by writing `off`. */
  dailyCapUsd: number | null;
  log: boolean;
  /** Days a question is kept: at most the 90 that the privacy policy promises. */
  logDays: number;
}

/** What the website's privacy policy promises. Change the policy first. */
export const MAX_LOG_DAYS = 90;
export const BACKUP_DAYS = 14;
/** One question can need several replies, and the most each can cost is set aside first. A cap below this could answer nothing. */
export const MIN_CAP_USD = 0.1;
/** The cap when none is written, so that leaving it out can't mean no limit. */
export const DEFAULT_CAP_USD = 2;

type Env = Record<string, string | undefined>;

/**
 * Where the log and its copies are. The chatbot and both scheduled jobs go by this, so that what one makes, the others
 * find and delete. Blank is the usual place, and a name that isn't a full path is inside the usual folder.
 */
export function readPlaces(env: Env) {
  const at = (name: string, usual: string) => resolve('/var/lib/hooklink', (env[name] ?? '').trim() || usual);
  return { db: at('ASK_DB', 'questions.db'), copies: at('ASK_BACKUPS', 'backups') };
}

/** Fails on a value it doesn't know: a cap with a typing mistake must not quietly mean no cap. */
export function readSettings(env: Env): Settings {
  const value = (name: string, usual: string) => (env[name] ?? '').trim().toLowerCase() || usual;
  const onOff = (name: string) => {
    const set = value(name, 'on');
    if (set !== 'on' && set !== 'off') throw new Error(`${name} is "${env[name]}". Use on or off.`);
    return set === 'on';
  };
  const cap = value('ASK_DAILY_CAP_USD', String(DEFAULT_CAP_USD));
  // Enough digits make a number that is not finite, which would be no cap at all.
  if (cap !== 'off' && !(/^\d+(\.\d+)?$/.test(cap) && Number.isFinite(Number(cap)) && Number(cap) >= MIN_CAP_USD)) throw new Error(`ASK_DAILY_CAP_USD is "${env['ASK_DAILY_CAP_USD']}". Use off, or dollars such as 2 or 0.50, and at least ${MIN_CAP_USD.toFixed(2)}.`);
  const logDays = readLogDays(env);
  const apiKey = (env['ANTHROPIC_API_KEY'] ?? '').trim();
  return { enabled: onOff('ASK_ENABLED') && apiKey !== '', apiKey, dailyCapUsd: cap === 'off' ? null : Number(cap), log: onOff('ASK_LOG'), logDays };
}

/** On its own, because cleaning up must work also when another setting is wrong. */
export function readLogDays(env: Env): number {
  const days = (env['ASK_LOG_DAYS'] ?? '').trim() || String(MAX_LOG_DAYS);
  if (!/^[1-9]\d?$/.test(days) || Number(days) > MAX_LOG_DAYS) throw new Error(`ASK_LOG_DAYS is "${env['ASK_LOG_DAYS']}". Use a whole number of days from 1 to ${MAX_LOG_DAYS}, which is what the privacy policy promises.`);
  return Number(days);
}
