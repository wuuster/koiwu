import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MARKER, optionsFrom, runAction, upsertComment } from '../src/action.js';
import { check, formatMarkdown } from '../src/check.js';

const fixture = (name) => fileURLToPath(new URL(`fixtures/${name}`, import.meta.url));

// A stand-in for the GitHub API: comments in memory, every request recorded.
function fakeGitHub({ comments = [], status = 200 } = {}) {
  const calls = [];
  let next = 100;
  const fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body && JSON.parse(init.body) });
    if (status !== 200 && init.method) return { ok: false, status };
    if (!init.method) return { ok: true, status: 200, json: async () => comments };
    if (init.method === 'POST') comments.push({ id: next++, body: JSON.parse(init.body).body, user: { type: 'Bot' } });
    else comments.find((c) => url.endsWith(`/${c.id}`)).body = JSON.parse(init.body).body;
    return { ok: true, status: 200, json: async () => ({}) };
  };
  return { fetch, calls, comments };
}

describe('the GitHub Action', () => {
  it('reads its inputs', () => {
    const { root, options, comment, failOnError } = optionsFrom({ GITHUB_WORKSPACE: '/repo', INPUT_WORKING_DIRECTORY: 'app', INPUT_SRC: 'src, lib', INPUT_STYLESHEETS: '@koiwu/react-hooklink-ui/forms.css\n@koiwu/react-hooklink-ui/table.css', INPUT_COMMENT: 'false', INPUT_FAIL_ON_ERROR: 'true' });
    assert.equal(root, resolve('/repo', 'app'));
    assert.deepEqual(options, { dirs: ['src', 'lib'], stylesheets: ['@koiwu/react-hooklink-ui/forms.css', '@koiwu/react-hooklink-ui/table.css'], skip: [] });
    assert.equal(comment, false);
    assert.equal(failOnError, true);
  });

  it('writes the summary and the output, comments once, then updates that comment', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hooklink-action-'));
    const event = join(dir, 'event.json');
    writeFileSync(event, JSON.stringify({ pull_request: { number: 28 } }));
    const env = { GITHUB_WORKSPACE: fixture('bad'), GITHUB_STEP_SUMMARY: join(dir, 'summary.md'), GITHUB_OUTPUT: join(dir, 'out'), GITHUB_EVENT_PATH: event, GITHUB_REPOSITORY: 'o/r', GITHUB_API_URL: 'https://api.example', INPUT_GITHUB_TOKEN: 't' };
    const gh = fakeGitHub();
    const first = await runAction({ env, fetch: gh.fetch, log: () => {} });
    assert.equal(first.exitCode, 1);
    assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /### Hooklink check failed/);
    assert.equal(readFileSync(env.GITHUB_OUTPUT, 'utf8'), 'passed=false\n');
    await runAction({ env: { ...env, INPUT_FAIL_ON_ERROR: 'false' }, fetch: gh.fetch, log: () => {} });
    assert.equal(gh.comments.length, 1);
    assert.deepEqual(gh.calls.filter((c) => c.method !== 'GET').map((c) => c.method), ['POST', 'PATCH']);
    assert.ok(gh.comments[0].body.startsWith(MARKER));
  });

  it('passes with exit code 0 and still reports when the comment can\'t be written', async () => {
    const logs = [];
    const gh = fakeGitHub({ status: 403 });
    const result = await runAction({ env: { GITHUB_WORKSPACE: fixture('good') }, fetch: gh.fetch, log: (l) => logs.push(l) });
    assert.equal(result.exitCode, 0);
    assert.equal(gh.calls.length, 0);
    assert.match(await upsertComment({ api: 'x', repo: 'o/r', pr: 1, token: 't', body: 'b', fetch: gh.fetch }), /can't add the comment|couldn't add the comment \(403\)/);
  });

  it('formats the report as Markdown, with problems as text', async () => {
    const md = formatMarkdown(await check(fixture('bad')), { marker: MARKER });
    assert.ok(md.startsWith(`${MARKER}\n### Hooklink check failed`));
    assert.match(md, /\| lint \| Fail \| 1 file checked: 1 error, 0 warnings\. \|/);
    assert.match(md, /```text\nsrc\/totals\.ts:2:\d+ error hooklink\/decimal-without-scale/);
  });
});
