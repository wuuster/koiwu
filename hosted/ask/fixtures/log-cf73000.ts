// The question log as commit cf73000 had it, unchanged but for the path of the import, to test going back to it. Don't edit.
// The questions people ask, so the docs can answer more of them, and what each day costs. One SQLite file.
import { DatabaseSync } from 'node:sqlite';
import type { Hold } from '../spend';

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
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY, time TEXT NOT NULL, chat TEXT NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL,
      answered INTEGER NOT NULL, asked_from TEXT NOT NULL, pages TEXT NOT NULL, helpful INTEGER, bot_guess INTEGER NOT NULL,
      tokens_in INTEGER NOT NULL, tokens_out INTEGER NOT NULL, cost_usd REAL NOT NULL, ms INTEGER NOT NULL, error TEXT, rejected TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS questions_time ON questions (time);
    CREATE TABLE IF NOT EXISTS spend (day TEXT PRIMARY KEY, usd REAL NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS holds (id INTEGER PRIMARY KEY, day TEXT NOT NULL, usd REAL NOT NULL) STRICT;
  `);
  const today = () => now().toISOString().slice(0, 10);
  const add = db.prepare('INSERT INTO spend VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET usd = usd + excluded.usd');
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
  const sum = (table: 'spend' | 'holds', day: string) => (db.prepare(`SELECT coalesce(sum(usd), 0) AS usd FROM ${table} WHERE day = ?`).get(day) as { usd: number }).usd;

  return {
    add(entry: Entry) {
      db.prepare(`INSERT INTO questions VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`).run(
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
      const id = alone(() => {
        if (cap !== null && sum('spend', day) + sum('holds', day) + usd > cap) return null;
        return db.prepare('INSERT INTO holds (day, usd) VALUES (?, ?)').run(day, usd).lastInsertRowid;
      });
      if (id === null) return null;
      return {
        settle(spent) {
          alone(() => {
            if (db.prepare('DELETE FROM holds WHERE id = ?').run(id).changes) add.run(day, spent);
          });
        },
      };
    },
    /** What today's replies cost, with those still being written, or lost in a crash, at the most they can cost. */
    spentToday: () => sum('spend', today()) + sum('holds', today()),
    /**
     * Deletes questions before they are `days` old, and says how many. It takes them an hour early, because it runs once
     * an hour. What is deleted is written over, in the file and in the log SQLite keeps beside it.
     */
    cleanUp(days: number) {
      const { changes } = db.prepare('DELETE FROM questions WHERE time <= ?').run(new Date(now().getTime() - days * DAY + HOUR).toISOString());
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      return Number(changes);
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
