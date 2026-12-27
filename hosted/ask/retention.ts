// Keeps the privacy policy's promise: questions go after 90 days, and copies after 14 more. A scheduled job runs this every
// hour, so it works also while the chatbot is stopped.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { QuestionLog } from './log';
import { BACKUP_DAYS } from './settings';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** A reader of the log is done in moments, so waiting for one is worth it. */
const TRIES = 5;
const COPY = /^questions-(\d{4}-\d\d-\d\d)\.db(?:[.-].*)?$/;

/** Deletes every copy that is too old, however few there are, and any left half made. A copy's day is in its name, not taken from the file's date. */
export function cleanBackups(folder: string, now = new Date()): string[] {
  if (!existsSync(folder)) return [];
  const gone = readdirSync(folder).filter((name) => {
    const day = COPY.exec(name)?.[1];
    if (day === undefined) return false;
    // From the start of its day, so a copy is never kept for more than the promised days.
    if (!(now.getTime() - Date.parse(`${day}T00:00:00Z`) < BACKUP_DAYS * DAY)) return true;
    if (name.endsWith('.db')) return false;
    // One that isn't finished may be being made at this moment, by another process. Left alone for an hour, it was cut off.
    const written = statSync(join(folder, name), { throwIfNoEntry: false })?.mtimeMs;
    return written !== undefined && now.getTime() - written >= HOUR;
  });
  for (const name of gone) rmSync(join(folder, name), { force: true });
  return gone;
}

/** Deletes what is too old, in the log and in its copies. One failing does not stop the other, but it is reported. */
export function cleanAll(log: QuestionLog, days: number, folder: string | undefined, now = new Date()): void {
  const failed: unknown[] = [];
  for (const work of [() => folder && cleanBackups(folder, now), () => log.cleanUp(days, TRIES)]) {
    try {
      work();
    } catch (error) {
      failed.push(error);
    }
  }
  if (failed.length) throw new AggregateError(failed, 'Old questions could not all be deleted.');
}

/** Cleans up, then makes today's copy. Nothing that should be gone is copied: if cleaning fails, no copy is made. */
export function backUp(log: QuestionLog, days: number, folder: string, now = new Date()): string {
  cleanAll(log, days, folder, now);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, `questions-${now.toISOString().slice(0, 10)}.db`);
  // A name of its own, so that two copies made at once can't write over each other.
  const made = `${file}.${randomUUID()}.new`;
  try {
    log.backUp(made);
    renameSync(made, file);
  } finally {
    rmSync(made, { force: true });
  }
  return file;
}
