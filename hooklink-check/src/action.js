// The GitHub Action: runs hooklink check, writes the report to the job summary, and keeps one comment on the pull
// request up to date with it. Inputs come in as INPUT_* environment variables from action.yml.
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check as runCheck, formatMarkdown, formatReport } from './check.js';

export const MARKER = '<!-- hooklink-check -->';

const list = (value) => (value ?? '').split(/[\n,]/).map((s) => s.trim()).filter(Boolean);

export function optionsFrom(env) {
  return {
    root: resolve(env.GITHUB_WORKSPACE ?? '.', env.INPUT_WORKING_DIRECTORY || '.'),
    options: {
      dirs: list(env.INPUT_SRC).length ? list(env.INPUT_SRC) : ['src'],
      ...(env.INPUT_PROJECT ? { project: env.INPUT_PROJECT } : {}),
      ...(env.INPUT_URL ? { url: env.INPUT_URL } : {}),
      stylesheets: list(env.INPUT_STYLESHEETS),
      skip: list(env.INPUT_SKIP),
      ...(env.INPUT_STRICT === 'true' ? { strict: true } : {}),
    },
    comment: env.INPUT_COMMENT !== 'false',
    failOnError: env.INPUT_FAIL_ON_ERROR !== 'false',
  };
}

/** Adds or updates the one comment that starts with MARKER. Returns what happened, never throws. */
export async function upsertComment({ api, repo, pr, token, body, fetch: request = fetch }) {
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' };
  try {
    let existing;
    for (let page = 1; page <= 10 && !existing; page++) {
      const res = await request(`${api}/repos/${repo}/issues/${pr}/comments?per_page=100&page=${page}`, { headers });
      if (!res.ok) return `couldn't read the comments (${res.status})`;
      const comments = await res.json();
      existing = comments.find((c) => typeof c.body === 'string' && c.body.startsWith(MARKER));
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

export async function runAction({ env = process.env, check = runCheck, fetch: request = fetch, log = console.log } = {}) {
  const { root, options, comment, failOnError } = optionsFrom(env);
  const report = await check(root, options);
  log(formatReport(report));
  const markdown = formatMarkdown(report, { marker: MARKER });
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, markdown);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `passed=${report.passed}\n`);

  let pr;
  try {
    const event = env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')) : {};
    pr = event.pull_request?.number;
  } catch {
    pr = undefined;
  }
  if (comment && pr && env.INPUT_GITHUB_TOKEN) {
    log(await upsertComment({ api: env.GITHUB_API_URL || 'https://api.github.com', repo: env.GITHUB_REPOSITORY, pr, token: env.INPUT_GITHUB_TOKEN, body: markdown, fetch: request }));
  }
  return { report, exitCode: !report.passed && failOnError ? 1 : 0 };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { exitCode } = await runAction();
  process.exitCode = exitCode;
}
