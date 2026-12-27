// The process behind https://hooklink.org/ask. nginx is in front of it, so it listens on this machine only.
import Anthropic from '@anthropic-ai/sdk';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import site from '../../website/site.json';
import { sayRelease } from '../release';
import { createAnswerer } from './answer';
import { databaseFailure } from './failure';
import { openLog } from './log';
import { loadSitePages } from './pages';
import { cleanAll } from './retention';
import { createAskServer } from './server';
import { readPlaces, readSettings } from './settings';

const file = process.env['ASK_ENV_FILE'] ?? '/etc/hooklink/ask.env';
if (existsSync(file)) process.loadEnvFile(file);

const settings = readSettings(process.env);
const pages = loadSitePages(process.env['ASK_PAGES'] ?? fileURLToPath(new URL('./pages', import.meta.url)));
const places = readPlaces(process.env);
const log = openLog(places.db);
// For trying it with a local copy of the site: ASK_EXTRA_ORIGIN=http://localhost:4173
const extra = process.env['ASK_EXTRA_ORIGIN'];
const origins = [new URL(site.url).origin, ...(extra ? [extra] : [])];

const cleanUp = () => {
  try {
    cleanAll(log, settings.logDays, places.copies);
  } catch (error) {
    const reasons = error instanceof AggregateError ? error.errors : [error];
    console.error('Old questions could not all be deleted:', reasons.map(databaseFailure).join(', '));
  }
};
// A scheduled job does this too, for when this process is stopped.
cleanUp();
setInterval(cleanUp, 60 * 60 * 1000).unref();

const port = Number(process.env['PORT'] ?? 4311);
sayRelease(createAskServer({
  // A key is needed to make a client. With none, the server says the assistant is off, and never gets as far as using it.
  // It must not try again by itself: only one attempt's money is set aside.
  answer: createAnswerer(new Anthropic({ apiKey: settings.apiKey || 'none', maxRetries: 0, timeout: 45_000 }), pages),
  log,
  settings,
  origins,
  routes: new Set(pages.map((page) => page.name)),
}), import.meta.url).listen(port, '127.0.0.1', () => {
  const cap = settings.dailyCapUsd === null ? 'no daily cap' : `$${settings.dailyCapUsd} a day`;
  console.log(`hooklink ask on 127.0.0.1:${port}: ${settings.enabled ? 'on' : settings.apiKey ? 'off' : 'off, no API key'}, ${cap}, log ${settings.log ? `kept ${settings.logDays} days` : 'off'}, ${pages.length} pages`);
});
