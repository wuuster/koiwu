// The GitHub Action: runs hooklink check, writes the report to the job summary and to a Markdown file. It takes no
// token, because the check runs the project's own tools and so the project's code. comment.js posts the report
// from a separate job (see README.md). Inputs come in as INPUT_* environment variables from action.yml.
import { appendFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check as runCheck, formatMarkdown, formatReport } from './check.js';
import { MARKER } from './comment.js';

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
    failOnError: env.INPUT_FAIL_ON_ERROR !== 'false',
  };
}

export async function runAction({ env = process.env, check = runCheck, log = console.log } = {}) {
  const { root, options, failOnError } = optionsFrom(env);
  const report = await check(root, options);
  log(formatReport(report));
  const markdown = formatMarkdown(report, { marker: MARKER });
  const file = join(env.RUNNER_TEMP || tmpdir(), 'hooklink-check.md');
  writeFileSync(file, markdown);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, markdown);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `passed=${report.passed}\nreport=${file}\n`);
  return { report, file, exitCode: !report.passed && failOnError ? 1 : 0 };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { exitCode } = await runAction();
  process.exitCode = exitCode;
}
