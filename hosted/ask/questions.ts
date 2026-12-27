// hooklink-questions: read what people asked the docs assistant, on the server.
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { openLog, StillReadable, type QuestionLog } from './log';
import { databaseFailure } from './failure';
import { groupByQuestion, since } from './report';
import { backUp, cleanAll, cleanBackups } from './retention';
import { BACKUP_DAYS, MAX_LOG_DAYS, readLogDays } from './settings';

const HELP = `Usage: hooklink-questions [options]

  --unanswered       Only questions the docs don't answer
  --last <time>      Only recent ones, such as 24h, 7d or 4w
  --each             Every question with its answer, instead of a count of each
  --bots             Include what looks like bots
  --limit <n>        How many to show (default 30)
  --json             Print as JSON
  --cost             Show totals and today's spending
  --backup <folder>  Delete what is too old, then copy the database into a folder
  --clean            Only delete what is too old, in the log and its copies

Every run first deletes questions older than ASK_LOG_DAYS (at most ${MAX_LOG_DAYS}) and copies older than ${BACKUP_DAYS} days.`;

const { values } = parseArgs({
  options: {
    unanswered: { type: 'boolean' }, last: { type: 'string' }, each: { type: 'boolean' }, bots: { type: 'boolean' },
    limit: { type: 'string', default: '30' }, json: { type: 'boolean' }, cost: { type: 'boolean' }, backup: { type: 'string' }, clean: { type: 'boolean' }, help: { type: 'boolean' },
  },
});
const file = process.env['ASK_DB'] ?? '/var/lib/hooklink/questions.db';
const copies = values.backup ?? process.env['ASK_BACKUPS'] ?? '/var/lib/hooklink/backups';

/** The days from the settings file. A mistake there must not keep questions for longer, so the usual 90 are used. */
function logDays(): number {
  try {
    const settings = process.env['ASK_ENV_FILE'] ?? '/etc/hooklink/ask.env';
    if (existsSync(settings)) process.loadEnvFile(settings);
    return readLogDays(process.env);
  } catch {
    console.error(`ASK_LOG_DAYS could not be read, so ${MAX_LOG_DAYS} days are used.`);
    return MAX_LOG_DAYS;
  }
}
/** Says what failed without repeating anything from a question. */
function tried(what: string, work: () => void) {
  try {
    work();
  } catch (error) {
    const reasons = error instanceof AggregateError ? error.errors : [error];
    console.error(`${what}: ${reasons.map((one) => one instanceof StillReadable || (one as { code?: string }).code === 'ERR_SQLITE_ERROR' ? databaseFailure(one) : ((one as { code?: string }).code ?? 'unknown error')).join(', ')}`);
    process.exitCode = 1;
  }
}

if (values.help) console.log(HELP);
else {
  // First, and on its own: copies go by their age also when the log is missing, broken or can't be opened.
  tried('Old copies could not all be deleted', () => cleanBackups(copies));
  let log: QuestionLog | undefined;
  // The scheduled job runs from the first deploy, before there is a question.
  if (existsSync(file)) tried('The question log could not be opened', () => { log = openLog(file); });
  else if (!values.clean && !values.backup) {
    console.error(`There is no question log at ${file} yet.`);
    process.exitCode = 1;
  }
  if (log) show(log);
}

function show(log: QuestionLog) {
  if (values.backup) tried('No copy was made', () => console.log(`Copied to ${backUp(log, logDays(), copies)}.`));
  else tried('Old questions could not all be deleted', () => cleanAll(log, logDays(), copies));
  if (!values.backup && !values.clean) {
    const rows = log.list({ since: values.last ? since(values.last) : undefined, unanswered: values.unanswered, bots: values.bots });
    const limit = Number(values.limit) || 30;
    if (values.cost) {
      const usd = rows.reduce((sum, row) => sum + row.costUsd, 0);
      console.log(`${rows.length} questions, $${usd.toFixed(4)}. Today so far, everything included: $${log.spentToday().toFixed(4)}.`);
    } else if (values.json) console.log(JSON.stringify(values.each ? rows.slice(0, limit) : groupByQuestion(rows).slice(0, limit), null, 2));
    else if (!rows.length) console.log('No questions match.');
    else if (values.each) {
      for (const row of rows.slice(0, limit)) {
        const thumb = row.helpful === null ? '' : row.helpful ? ', thumbs up' : ', thumbs down';
        console.log(`${row.time.slice(0, 16).replace('T', ' ')}  ${row.question}\n    ${row.error ? `failed: ${row.error}` : `${row.answered ? 'answered' : row.rejected ? `held back (${row.rejected})` : 'not in the docs'} from ${row.pages.join(', ') || 'no page'}${thumb}`}${row.askedFrom ? `, asked on ${row.askedFrom}` : ''}\n    ${row.answer.replace(/\s+/g, ' ').slice(0, 300)}\n`);
      }
    } else {
      console.log(' TIMES  QUESTION');
      for (const { times, question } of groupByQuestion(rows).slice(0, limit)) console.log(`${String(times).padStart(6)}  ${question.replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  log.close();
}
