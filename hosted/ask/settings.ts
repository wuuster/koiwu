// What can be changed without a deploy, from /etc/hooklink/ask.env. A change needs a restart of the hooklink-ask app.
export interface Settings {
  /** False when it is switched off, or when there is no API key. */
  enabled: boolean;
  apiKey: string;
  /** The most dollars a day, or null for no cap. */
  dailyCapUsd: number | null;
  log: boolean;
  /** Days a question is kept. */
  logDays: number;
}

type Env = Record<string, string | undefined>;

/** Fails on a value it doesn't know: a cap with a typing mistake must not quietly mean no cap. */
export function readSettings(env: Env): Settings {
  const value = (name: string, usual: string) => (env[name] ?? '').trim().toLowerCase() || usual;
  const onOff = (name: string) => {
    const set = value(name, 'on');
    if (set !== 'on' && set !== 'off') throw new Error(`${name} is "${env[name]}". Use on or off.`);
    return set === 'on';
  };
  const cap = value('ASK_DAILY_CAP_USD', 'off');
  if (cap !== 'off' && !(/^\d+(\.\d+)?$/.test(cap) && Number(cap) > 0)) throw new Error(`ASK_DAILY_CAP_USD is "${env['ASK_DAILY_CAP_USD']}". Use off, or dollars such as 2 or 0.50.`);
  const days = value('ASK_LOG_DAYS', '90');
  if (!/^[1-9]\d{0,3}$/.test(days)) throw new Error(`ASK_LOG_DAYS is "${env['ASK_LOG_DAYS']}". Use a whole number of days, such as 90.`);
  const apiKey = (env['ANTHROPIC_API_KEY'] ?? '').trim();
  return { enabled: onOff('ASK_ENABLED') && apiKey !== '', apiKey, dailyCapUsd: cap === 'off' ? null : Number(cap), log: onOff('ASK_LOG'), logDays: Number(days) };
}
