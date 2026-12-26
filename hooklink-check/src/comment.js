// Keeps one comment on a pull request with the report that action.js wrote. It is the only part that holds a token,
// so it imports nothing from the project or the check: it reads one text file and sends it to GitHub. The file was
// written by a job that ran the pull request's code, so it is treated as text from a stranger.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARKER = '<!-- hooklink-check -->';
// GitHub refuses a comment over 65,536 characters.
const LIMIT = 60_000;

/**
 * Adds or updates the one comment by `author` that starts with MARKER. A comment with the marker written by anyone
 * else is left alone. Returns what happened, never throws.
 */
export async function upsertComment({ api, repo, pr, token, body, author = 'github-actions[bot]', fetch: request = fetch }) {
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' };
  try {
    let existing;
    for (let page = 1; page <= 10 && !existing; page++) {
      const res = await request(`${api}/repos/${repo}/issues/${pr}/comments?per_page=100&page=${page}`, { headers });
      if (!res.ok) return `couldn't read the comments (${res.status})`;
      const comments = await res.json();
      existing = comments.find((c) => c.user?.login === author && typeof c.body === 'string' && c.body.startsWith(MARKER));
      if (comments.length < 100) break;
    }
    const url = existing ? `${api}/repos/${repo}/issues/comments/${existing.id}` : `${api}/repos/${repo}/issues/${pr}/comments`;
    const res = await request(url, { method: existing ? 'PATCH' : 'POST', headers, body: JSON.stringify({ body }) });
    // A pull request from a fork gets a read-only token, so the comment can't be written: the summary still is.
    if (!res.ok) return `couldn't ${existing ? 'update' : 'add'} the comment (${res.status}); a pull request from a fork can't be commented on`;
    return existing ? 'updated the comment' : 'added a comment';
  } catch (error) {
    return `couldn't comment: ${error.message}`;
  }
}

export async function runComment({ env = process.env, fetch: request = fetch, log = console.log } = {}) {
  let pr;
  try {
    pr = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')).pull_request?.number;
  } catch {
    pr = undefined;
  }
  if (!pr) return log('not a pull request, so there is nothing to comment on');
  if (!env.INPUT_GITHUB_TOKEN) return log('no token, so the comment is left out');
  let body;
  try {
    body = readFileSync(resolve(env.GITHUB_WORKSPACE ?? '.', env.INPUT_REPORT || 'hooklink-check.md'), 'utf8');
  } catch (error) {
    return log(`there is no report to post: ${error.message}`);
  }
  if (!body.startsWith(MARKER)) return log('that file is not a hooklink check report, so it is not posted');
  if (body.length > LIMIT) body = `${body.slice(0, LIMIT)}\n\n(cut short: the full report is in the check job's summary)\n`;
  log(await upsertComment({ api: env.GITHUB_API_URL || 'https://api.github.com', repo: env.GITHUB_REPOSITORY, pr, token: env.INPUT_GITHUB_TOKEN, author: env.INPUT_COMMENT_AUTHOR || undefined, body, fetch: request }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await runComment();
