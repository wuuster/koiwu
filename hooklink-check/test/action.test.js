import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { optionsFrom, runAction } from '../src/action.js';
import { check, formatMarkdown } from '../src/check.js';
import { MARKER, runComment, upsertComment } from '../src/comment.js';

const fixture = (name) => fileURLToPath(new URL(`fixtures/${name}`, import.meta.url));

// A stand-in for the GitHub API: comments in memory, every request recorded.
function fakeGitHub({ comments = [], status = 200 } = {}) {
  const calls = [];
  let next = 100;
  const fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body && JSON.parse(init.body) });
    if (status !== 200 && init.method) return { ok: false, status };
    if (!init.method) return { ok: true, status: 200, json: async () => comments };
    if (init.method === 'POST') comments.push({ id: next++, body: JSON.parse(init.body).body, user: { login: 'github-actions[bot]' } });
    else comments.find((c) => url.endsWith(`/${c.id}`)).body = JSON.parse(init.body).body;
    return { ok: true, status: 200, json: async () => ({}) };
  };
  return { fetch, calls, comments };
}

/** A pull request's event file and a folder for the runner's files. */
function pullRequest() {
  const dir = mkdtempSync(join(tmpdir(), 'hooklink-action-'));
  const event = join(dir, 'event.json');
  writeFileSync(event, JSON.stringify({ pull_request: { number: 28 } }));
  return { dir, env: { RUNNER_TEMP: dir, GITHUB_WORKSPACE: dir, GITHUB_EVENT_PATH: event, GITHUB_REPOSITORY: 'o/r', GITHUB_API_URL: 'https://api.example', INPUT_GITHUB_TOKEN: 't' } };
}

describe('the GitHub Action', () => {
  it('reads its inputs', () => {
    const { root, options, failOnError } = optionsFrom({ GITHUB_WORKSPACE: '/repo', INPUT_WORKING_DIRECTORY: 'app', INPUT_SRC: 'src, lib', INPUT_STYLESHEETS: '@koiwu/react-hooklink-ui/forms.css\n@koiwu/react-hooklink-ui/table.css', INPUT_FAIL_ON_ERROR: 'true' });
    assert.equal(root, resolve('/repo', 'app'));
    assert.deepEqual(options, { dirs: ['src', 'lib'], stylesheets: ['@koiwu/react-hooklink-ui/forms.css', '@koiwu/react-hooklink-ui/table.css'], skip: [] });
    assert.equal(failOnError, true);
  });

  it('writes the summary, the outputs and the report file, and takes no token', async () => {
    const { dir } = pullRequest();
    const env = { RUNNER_TEMP: dir, GITHUB_WORKSPACE: fixture('bad'), GITHUB_STEP_SUMMARY: join(dir, 'summary.md'), GITHUB_OUTPUT: join(dir, 'out') };
    const result = await runAction({ env, log: () => {} });
    assert.equal(result.exitCode, 1);
    assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /### Hooklink check failed/);
    assert.equal(readFileSync(env.GITHUB_OUTPUT, 'utf8'), `passed=false\nreport=${result.file}\n`);
    assert.ok(readFileSync(result.file, 'utf8').startsWith(MARKER));
    // The step that runs the project's code is never handed the token.
    for (const file of ['../action.yml', '../src/action.js']) assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'), /GITHUB_TOKEN|github\.token/);
  });

  it('passes with exit code 0', async () => {
    const { dir } = pullRequest();
    assert.equal((await runAction({ env: { RUNNER_TEMP: dir, GITHUB_WORKSPACE: fixture('good') }, log: () => {} })).exitCode, 0);
  });
});

describe('the comment', () => {
  it('comments once, then updates that comment, and leaves a marker written by someone else', async () => {
    const { dir, env } = pullRequest();
    writeFileSync(join(dir, 'hooklink-check.md'), `${MARKER}\nfirst`);
    const gh = fakeGitHub({ comments: [{ id: 1, body: `${MARKER}\nnot ours`, user: { login: 'someone' } }] });
    await runComment({ env, fetch: gh.fetch, log: () => {} });
    writeFileSync(join(dir, 'hooklink-check.md'), `${MARKER}\nsecond`);
    await runComment({ env, fetch: gh.fetch, log: () => {} });
    assert.deepEqual(gh.calls.filter((c) => c.method !== 'GET').map((c) => c.method), ['POST', 'PATCH']);
    assert.deepEqual(gh.comments.map((c) => c.body), [`${MARKER}\nnot ours`, `${MARKER}\nsecond`]);
  });

  it('posts only a report, cuts a long one short, and says when it can\'t write', async () => {
    const { dir, env } = pullRequest();
    const logs = [];
    const gh = fakeGitHub();
    const post = () => runComment({ env, fetch: gh.fetch, log: (l) => logs.push(l) });
    await post();
    writeFileSync(join(dir, 'hooklink-check.md'), 'anything else');
    await post();
    assert.equal(gh.calls.length, 0);
    writeFileSync(join(dir, 'hooklink-check.md'), `${MARKER}\n${'x'.repeat(70_000)}`);
    await post();
    assert.ok(gh.comments[0].body.length < 65_536);
    assert.match(logs.join('\n'), /no report[\s\S]*not a hooklink check report[\s\S]*added a comment/);
    assert.match(await upsertComment({ api: 'x', repo: 'o/r', pr: 1, token: 't', body: 'b', fetch: fakeGitHub({ status: 403 }).fetch }), /couldn't add the comment \(403\)/);
  });
});

describe('the report', () => {
  it('formats the report as Markdown, with problems as text', async () => {
    const md = formatMarkdown(await check(fixture('bad')), { marker: MARKER });
    assert.ok(md.startsWith(`${MARKER}\n### Hooklink check failed`));
    assert.match(md, /\| lint \| Fail \| 1 file checked: 1 error, 0 warnings\. \|/);
    assert.match(md, /```text\nsrc\/totals\.ts:2:\d+ error hooklink\/decimal-without-scale/);
  });
});
