// The questions people ask, so the docs can answer more of them, and what each day costs. One SQLite file.
import { randomInt } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { Hold } from './spend';

export interface Entry {
  id: string;
  /** A random id for one conversation, made in the browser. */
  chat: string;
  question: string;
  answer: string;
  answered: boolean;
  askedFrom: string;
  pages: string[];
  botGuess: boolean;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  ms: number;
  /** Why the model's own words were held back, if they were. */
  rejected?: string | null;
  /** The kind of failure, from the fixed list in failure.ts. Never a message, which can repeat the question. */
  error?: string;
}
export interface Row extends Omit<Entry, 'error' | 'rejected'> {
  time: string;
  helpful: boolean | null;
  rejected: string | null;
  error: string | null;
}
export interface Filter {
  /** An ISO time. */
  since?: string;
  unanswered?: boolean;
  /** Bots are left out unless this is set. */
  bots?: boolean;
}

/** Questions were deleted, but their words could not yet be removed from the file SQLite keeps beside the database. */
export class StillReadable extends Error {
  override name = 'StillReadable';
}

/**
 * An id for money that is set aside. It is random, so settling an old one again can't touch a newer one. It is a number,
 * because the first version with holds has them so: both versions count the same table, also after going back to that one.
 */
const newId = () => randomInt(1, 2 ** 47);

/**
 * Makes the tables, or brings those of an earlier version up to date. Each step is done once: `user_version` counts them.
 * To change a table, add a step. Never edit one that has been on the server. The version before must still be able to use
 * the file, because setup.sh can go back to it, so what is spent and set aside stays where that version looks for it.
 */
const STEPS: Array<(db: DatabaseSync) => void> = [
  (db) => db.exec(`
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY, time TEXT NOT NULL, chat TEXT NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL,
      answered INTEGER NOT NULL, asked_from TEXT NOT NULL, pages TEXT NOT NULL, helpful INTEGER, bot_guess INTEGER NOT NULL,
      tokens_in INTEGER NOT NULL, tokens_out INTEGER NOT NULL, cost_usd REAL NOT NULL, ms INTEGER NOT NULL, error TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS questions_time ON questions (time);
    CREATE TABLE IF NOT EXISTS spend (day TEXT PRIMARY KEY, usd REAL NOT NULL) STRICT;
  `),
  (db) => {
    // Earlier versions had no step count, and one of them already had this column and the table of holds.
    const columns = db.prepare('PRAGMA table_info(questions)').all() as Array<{ name: string }>;
    if (!columns.some(({ name }) => name === 'rejected')) db.exec('ALTER TABLE questions ADD COLUMN rejected TEXT');
    db.exec('CREATE TABLE IF NOT EXISTS holds (id INTEGER PRIMARY KEY, day TEXT NOT NULL, usd REAL NOT NULL) STRICT');
  },
  (db) => {
    // One version kept the holds in a table of another name, which the version before it, after a rollback, did not look at.
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'reservations'").get()) return;
    db.exec('CREATE TABLE IF NOT EXISTS holds (id INTEGER PRIMARY KEY, day TEXT NOT NULL, usd REAL NOT NULL) STRICT');
    for (const { day, usd } of db.prepare('SELECT day, usd FROM reservations').all()) db.prepare('INSERT INTO holds (id, day, usd) VALUES (?, ?, ?)').run(newId(), day!, usd!);
    db.exec('DROP TABLE reservations');
  },
];
function upgrade(db: DatabaseSync) {
  const { user_version: done } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (const step of STEPS.slice(done)) step(db);
  if (done < STEPS.length) db.exec(`PRAGMA user_version = ${STEPS.length}`);
}

export type QuestionLog = ReturnType<typeof openLog>;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * Takes out what a person may paste by mistake: email addresses, API keys and tokens, and long card or phone numbers.
 * It can't catch everything, which is why the panel asks people not to share private information.
 */
export const redact = (text: string) =>
  text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    .replace(/\beyJ[\w-]{8,}\.[\w-]+\.[\w-]+/g, '[token]')
    .replace(/\b(?:sk|pk|rk|ghp|gho|ghs|github_pat|npm|xox[abprs]|AKIA|AIza)[-_]?[A-Za-z0-9_-]{16,}/g, '[key]')
    .replace(/\b(?:\d[ -]?){12,18}\d\b/g, '[number]')
    // Any other long run of mixed letters and digits, as keys and passwords are. Names in code have no digits like that.
    .replace(/\b(?=[A-Za-z_-]*\d)(?=[\d_-]*[A-Za-z])[A-Za-z0-9_-]{32,}\b/g, '[key]');

export function openLog(file: string, now: () => Date = () => new Date()) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    PRAGMA secure_delete = ON;
  `);
  const today = () => now().toISOString().slice(0, 10);
  /** Takes the write lock at the start, so that two processes can't both read a total before either adds to it. */
  const alone = <T>(work: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  alone(() => upgrade(db));
  const addSpend = db.prepare('INSERT INTO spend (day, usd) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET usd = usd + excluded.usd');
  const sum = (table: 'spend' | 'holds', day: string) => (db.prepare(`SELECT coalesce(sum(usd), 0) AS usd FROM ${table} WHERE day = ?`).get(day) as { usd: number }).usd;

  return {
    add(entry: Entry) {
      db.prepare(`
        INSERT INTO questions (id, time, chat, question, answer, answered, asked_from, pages, bot_guess, tokens_in, tokens_out, cost_usd, ms, error, rejected)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        entry.id, now().toISOString(), entry.chat, redact(entry.question), redact(entry.answer), Number(entry.answered), entry.askedFrom,
        JSON.stringify(entry.pages), Number(entry.botGuess), entry.tokensIn, entry.tokensOut, entry.costUsd, Math.round(entry.ms), entry.error ?? null, entry.rejected ?? null,
      );
    },
    /** Whether there was an answer with that id. */
    rate: (id: string, helpful: boolean) => db.prepare('UPDATE questions SET helpful = ? WHERE id = ?').run(Number(helpful), id).changes > 0,
    /**
     * Sets money aside for one reply, or gives null when that could take the day past `cap`. Money set aside counts as
     * spent until it is settled. If the process dies first it stays counted, so a crash can't make room for more.
     * Counted whether or not questions are logged. Days are UTC, and a reply belongs to the day it was asked for.
     */
    reserve(usd: number, cap: number | null): Hold | null {
      const day = today();
      const id = newId();
      const held = alone(() => {
        if (cap !== null && sum('spend', day) + sum('holds', day) + usd > cap) return false;
        db.prepare('INSERT INTO holds (id, day, usd) VALUES (?, ?, ?)').run(id, day, usd);
        return true;
      });
      if (!held) return null;
      let settled = false;
      return {
        settle(spent) {
          if (settled) return;
          alone(() => {
            if (db.prepare('DELETE FROM holds WHERE id = ?').run(id).changes) addSpend.run(day, spent);
          });
          // Only now: when the database was busy, it can be tried again.
          settled = true;
        },
      };
    },
    /** What today's replies cost, with those still being written, or lost in a crash, at the most they can cost. */
    spentToday: () => sum('spend', today()) + sum('holds', today()),
    /**
     * Deletes questions before they are `days` old, and says how many. It takes them an hour early, because it runs once
     * an hour. What is deleted is written over in the file, and the log SQLite keeps beside it is emptied. That last part
     * can't happen while another process is reading an older state, so it is tried again, and `StillReadable` is thrown when
     * the words may still be in that file. The next run empties it, whether or not it has anything to delete.
     */
    cleanUp(days: number, tries = 1) {
      const { changes } = db.prepare('DELETE FROM questions WHERE time <= ?').run(new Date(now().getTime() - days * DAY + HOUR).toISOString());
      for (let i = 1; ; i++) {
        const { busy, log } = db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get() as { busy: number; log: number };
        if (!busy && log <= 0) return Number(changes);
        if (i >= tries) throw new StillReadable('Deleted questions are still in the write-ahead log.');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
      }
    },
    list({ since = '', unanswered = false, bots = false }: Filter = {}): Row[] {
      const rows = db
        .prepare(`SELECT * FROM questions WHERE time >= ? ${unanswered ? 'AND answered = 0 AND error IS NULL' : ''} ${bots ? '' : 'AND bot_guess = 0'} ORDER BY time DESC`)
        .all(since) as Array<Record<string, string | number | null>>;
      return rows.map((row) => ({
        id: String(row['id']), time: String(row['time']), chat: String(row['chat']), question: String(row['question']), answer: String(row['answer']),
        answered: row['answered'] === 1, askedFrom: String(row['asked_from']), pages: JSON.parse(String(row['pages'])) as string[],
        helpful: row['helpful'] === null ? null : row['helpful'] === 1, botGuess: row['bot_guess'] === 1,
        tokensIn: Number(row['tokens_in']), tokensOut: Number(row['tokens_out']), costUsd: Number(row['cost_usd']), ms: Number(row['ms']),
        error: row['error'] === null ? null : String(row['error']), rejected: row['rejected'] === null ? null : String(row['rejected']),
      }));
    },
    /** Writes a complete copy to a new file, while questions keep arriving. */
    backUp(to: string) {
      db.prepare('VACUUM INTO ?').run(to);
    },
    close: () => db.close(),
  };
}
