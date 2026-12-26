// The questions people ask, so the docs can answer more of them, and what each day costs. One SQLite file.
import { DatabaseSync } from 'node:sqlite';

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
  error?: string;
}
export interface Row extends Omit<Entry, 'error'> {
  time: string;
  helpful: boolean | null;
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

const DAY = 24 * 60 * 60 * 1000;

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
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY, time TEXT NOT NULL, chat TEXT NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL,
      answered INTEGER NOT NULL, asked_from TEXT NOT NULL, pages TEXT NOT NULL, helpful INTEGER, bot_guess INTEGER NOT NULL,
      tokens_in INTEGER NOT NULL, tokens_out INTEGER NOT NULL, cost_usd REAL NOT NULL, ms INTEGER NOT NULL, error TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS questions_time ON questions (time);
    CREATE TABLE IF NOT EXISTS spend (day TEXT PRIMARY KEY, usd REAL NOT NULL) STRICT;
  `);
  const today = () => now().toISOString().slice(0, 10);

  return {
    add(entry: Entry) {
      db.prepare(`INSERT INTO questions VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`).run(
        entry.id, now().toISOString(), entry.chat, redact(entry.question), redact(entry.answer), Number(entry.answered), entry.askedFrom,
        JSON.stringify(entry.pages), Number(entry.botGuess), entry.tokensIn, entry.tokensOut, entry.costUsd, Math.round(entry.ms), entry.error ?? null,
      );
    },
    /** Whether there was an answer with that id. */
    rate: (id: string, helpful: boolean) => db.prepare('UPDATE questions SET helpful = ? WHERE id = ?').run(Number(helpful), id).changes > 0,
    /** Counted whether or not questions are logged, so that the cap always works. Days are UTC. */
    addSpend(usd: number) {
      db.prepare('INSERT INTO spend VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET usd = usd + excluded.usd').run(today(), usd);
    },
    spentToday: () => (db.prepare('SELECT usd FROM spend WHERE day = ?').get(today()) as { usd: number } | undefined)?.usd ?? 0,
    /** Deletes questions older than `days`, and says how many. */
    cleanUp(days: number) {
      return Number(db.prepare('DELETE FROM questions WHERE time < ?').run(new Date(now().getTime() - days * DAY).toISOString()).changes);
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
        error: row['error'] === null ? null : String(row['error']),
      }));
    },
    /** Writes a complete copy to a new file, while questions keep arriving. */
    backUp(to: string) {
      db.prepare('VACUUM INTO ?').run(to);
    },
    close: () => db.close(),
  };
}
