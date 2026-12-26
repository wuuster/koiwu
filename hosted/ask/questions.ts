// hooklink-questions: read what people asked the docs assistant, on the server.
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { openLog } from './log';
import { groupByQuestion, since } from './report';

const HELP = `Usage: hooklink-questions [options]

  --unanswered       Only questions the docs don't answer
  --last <time>      Only recent ones, such as 24h, 7d or 4w
  --each             Every question with its answer, instead of a count of each
  --bots             Include what looks like bots
  --limit <n>        How many to show (default 30)
  --json             Print as JSON
  --cost             Show totals and today's spending
  --backup <folder>  Copy the database into a folder, and keep the newest 14 copies`;

const { values } = parseArgs({
  options: {
    unanswered: { type: 'boolean' }, last: { type: 'string' }, each: { type: 'boolean' }, bots: { type: 'boolean' },
    limit: { type: 'string', default: '30' }, json: { type: 'boolean' }, cost: { type: 'boolean' }, backup: { type: 'string' }, help: { type: 'boolean' },
  },
});
const file = process.env['ASK_DB'] ?? '/var/lib/hooklink/questions.db';

if (values.help) console.log(HELP);
else if (!existsSync(file)) {
  console.error(`There is no question log at ${file} yet.`);
  process.exitCode = 1;
} else {
  const log = openLog(file);
  if (values.backup) {
    const name = `questions-${new Date().toISOString().slice(0, 10)}.db`;
    // The copy is made as a new file, so one from earlier today makes way.
    rmSync(join(values.backup, name), { force: true });
    log.backUp(join(values.backup, name));
    const copies = readdirSync(values.backup).filter((one) => /^questions-\d{4}-\d\d-\d\d\.db$/.test(one)).sort();
    for (const old of copies.slice(0, -14)) rmSync(join(values.backup, old));
    console.log(`Copied to ${join(values.backup, name)}.`);
  } else {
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
        console.log(`${row.time.slice(0, 16).replace('T', ' ')}  ${row.question}\n    ${row.error ? `failed: ${row.error}` : `${row.answered ? 'answered' : 'not in the docs'} from ${row.pages.join(', ') || 'no page'}${thumb}`}${row.askedFrom ? `, asked on ${row.askedFrom}` : ''}\n    ${row.answer.replace(/\s+/g, ' ').slice(0, 300)}\n`);
      }
    } else {
      console.log(' TIMES  QUESTION');
      for (const { times, question } of groupByQuestion(rows).slice(0, limit)) console.log(`${String(times).padStart(6)}  ${question.replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  log.close();
}
