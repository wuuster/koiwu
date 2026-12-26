import type { Row } from './log';

const UNITS: Record<string, number> = { h: 1, d: 24, w: 24 * 7 };

/** `7d` as the ISO time that long ago. */
export function since(text: string, now = Date.now()): string {
  const [, count, unit] = /^(\d{1,4})([hdw])$/.exec(text) ?? [];
  if (!count || !unit) throw new Error(`"${text}" is not a time such as 24h, 7d or 4w.`);
  return new Date(now - Number(count) * UNITS[unit]! * 60 * 60 * 1000).toISOString();
}

/** The same question asked twice, but for capitals, spaces and the mark at its end, is counted once. Most asked first. */
export function groupByQuestion(rows: readonly Row[]): Array<{ times: number; question: string }> {
  const groups = new Map<string, { times: number; question: string }>();
  for (const { question } of rows) {
    const key = question.toLowerCase().replace(/\s+/g, ' ').replace(/[?!.\s]+$/, '').trim();
    const group = groups.get(key);
    if (group) group.times += 1;
    else groups.set(key, { times: 1, question });
  }
  return [...groups.values()].sort((a, b) => b.times - a.times);
}
