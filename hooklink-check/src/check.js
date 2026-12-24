// hooklink check: the Hooklink lint rules, a type check and an accessibility test, run on one project, with one
// pass or fail at the end. It uses the ESLint, TypeScript, typescript-eslint, Playwright and axe-core that the
// project has installed, so it adds none of them and checks with the versions the project builds with.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Each step ends as one of these. `not-run` means the step couldn't run, which fails the check. */
export const PASS = 'pass';
export const FAIL = 'fail';
export const NOT_RUN = 'not-run';
export const SKIPPED = 'skipped';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const IGNORE = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.next', 'out']);

/**
 * A module from the project's own node_modules (or a parent folder's, as in a workspace), or undefined when the
 * project doesn't have it. Global installs and NODE_PATH don't count, since the check is about the project.
 */
export function fromProject(root, name) {
  let path;
  try {
    path = createRequire(join(resolve(root), 'package.json')).resolve(name);
  } catch {
    return undefined;
  }
  for (let dir = resolve(root); ; dir = dirname(dir)) {
    if (path.startsWith(join(dir, 'node_modules') + sep)) return path;
    if (dirname(dir) === dir) return undefined;
  }
}

async function importFromProject(root, name) {
  const path = fromProject(root, name);
  return path ? import(pathToFileURL(path).href) : undefined;
}

export function sourceFiles(root, dirs) {
  const out = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      if (IGNORE.has(entry) || entry.startsWith('.')) continue;
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) walk(path);
      else if (SOURCE.test(entry) && !/\.d\.[cm]?ts$/.test(entry)) out.push(path);
    }
  };
  for (const dir of dirs) walk(resolve(root, dir));
  return out.sort();
}

async function loadPlugin() {
  try {
    return (await import('@koiwu/eslint-plugin-hooklink')).default;
  } catch {
    // In the Hooklink repository the plugin is a sibling folder, not an installed package.
    return (await import(new URL('../../eslint-plugin-hooklink/src/index.js', import.meta.url).href)).default;
  }
}

/**
 * The Hooklink lint rules on the project's source files, with the plugin's recommended preset: errors fail the
 * step and warnings are listed. With `strict`, every rule is an error.
 */
export async function lintStep(root, { dirs = ['src'], stylesheets = [], strict = false } = {}) {
  const eslint = await importFromProject(root, 'eslint');
  if (!eslint?.Linter) return { name: 'lint', status: NOT_RUN, summary: 'ESLint is not installed in this project. Install eslint as a dev dependency.' };
  const files = sourceFiles(root, dirs);
  if (!files.length) return { name: 'lint', status: NOT_RUN, summary: `No source files in ${dirs.join(', ')}. Pass --src with the folders to check.` };
  const ts = await importFromProject(root, 'typescript-eslint');
  const plugin = await loadPlugin();
  const linter = new eslint.Linter({ configType: 'flat' });
  const parser = ts?.default?.parser ?? ts?.parser;
  const config = [
    { files: ['**/*.{js,jsx,mjs,cjs}'], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } }, sourceType: 'module' } },
    ...(parser ? [{ files: ['**/*.{ts,tsx,mts,cts}'], languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } } }] : []),
    { files: ['**/*'], ...(strict ? plugin.configs.strict : plugin.configs.recommended), settings: { hooklink: { stylesheets } } },
  ];
  const problems = [];
  let skipped = 0;
  for (const file of files) {
    if (/\.[cm]?tsx?$/.test(file) && !parser) {
      skipped++;
      continue;
    }
    const name = relative(root, file);
    for (const m of linter.verify(readFileSync(file, 'utf8'), config, name)) {
      // Only the Hooklink rules and files that can't be read; the project's own lint runs its other rules.
      if (m.ruleId ? !m.ruleId.startsWith('hooklink/') : !m.fatal) continue;
      problems.push({ file: name, line: m.line, column: m.column, rule: m.ruleId ?? 'parse', severity: m.severity === 2 ? 'error' : 'warning', message: m.message });
    }
  }
  const errors = problems.filter((p) => p.severity === 'error').length;
  const warnings = problems.length - errors;
  const checked = files.length - skipped;
  const note = skipped ? ` ${count(skipped, 'TypeScript file was', 'TypeScript files were')} left out because typescript-eslint is not installed.` : '';
  return {
    name: 'lint',
    status: errors ? FAIL : skipped && !checked ? NOT_RUN : PASS,
    summary: `${count(checked, 'file')} checked: ${count(errors, 'error')}, ${count(warnings, 'warning')}.${note}`,
    problems,
  };
}

/** The project's own TypeScript, run with its tsconfig and nothing written. */
export function typesStep(root, { project = 'tsconfig.json' } = {}) {
  const config = resolve(root, project);
  if (!existsSync(config)) return { name: 'types', status: SKIPPED, summary: `No ${project}, so there is nothing to type check.` };
  const tsc = fromProject(root, 'typescript/bin/tsc');
  if (!tsc) return { name: 'types', status: NOT_RUN, summary: 'TypeScript is not installed in this project, though it has a tsconfig. Install typescript as a dev dependency.' };
  const run = spawnSync(process.execPath, [tsc, '--noEmit', '--pretty', 'false', '-p', config], { cwd: root, encoding: 'utf8' });
  const lines = `${run.stdout}${run.stderr}`.split('\n').filter((l) => /error TS\d+/.test(l));
  const problems = lines.map((l) => {
    const m = /^(.*?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(l);
    return m ? { file: m[1], line: Number(m[2]), column: Number(m[3]), rule: m[4], severity: 'error', message: m[5] } : { file: '', line: 0, column: 0, rule: 'tsc', severity: 'error', message: l.trim() };
  });
  if (run.status !== 0 && !problems.length) return { name: 'types', status: FAIL, summary: `tsc stopped with code ${run.status}: ${(run.stderr || run.stdout).trim().slice(0, 300)}` };
  return { name: 'types', status: problems.length ? FAIL : PASS, summary: problems.length ? `${count(problems.length, 'type error')}.` : 'No type errors.', problems };
}

/**
 * axe-core in a real browser on a page of the running app, through the project's Playwright. Only serious and
 * critical violations fail the step; the others are listed as warnings, and fail it too with `strict`.
 */
export async function accessibilityStep(root, { url, open = openWithPlaywright, strict = false } = {}) {
  if (!url) return { name: 'accessibility', status: SKIPPED, summary: 'No page to test. Pass --url with a page of the running app, such as http://localhost:5173.' };
  const axe = fromProject(root, 'axe-core/axe.min.js');
  if (!axe) return { name: 'accessibility', status: NOT_RUN, summary: 'axe-core is not installed in this project. Install axe-core as a dev dependency.' };
  let violations;
  try {
    violations = await open(root, url, axe);
  } catch (error) {
    return { name: 'accessibility', status: NOT_RUN, summary: `The page could not be tested: ${String(error?.message ?? error).split('\n')[0]}` };
  }
  const problems = violations.flatMap((v) =>
    v.nodes.map((n) => ({ file: url, line: 0, column: 0, rule: v.id, severity: v.impact === 'serious' || v.impact === 'critical' ? 'error' : 'warning', message: `${v.help} (${v.impact}): ${n.target.join(' ')}` })),
  );
  if (strict) for (const p of problems) p.severity = 'error';
  const errors = problems.filter((p) => p.severity === 'error').length;
  return { name: 'accessibility', status: errors ? FAIL : PASS, summary: `${errors} serious or critical, ${problems.length - errors} other.`, problems };
}

async function openWithPlaywright(root, url, axePath) {
  const playwright = await importFromProject(root, 'playwright');
  if (!playwright) throw new Error('Playwright is not installed in this project. Install playwright as a dev dependency.');
  const chromium = playwright.chromium ?? playwright.default?.chromium;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.addScriptTag({ path: axePath });
    const result = await page.evaluate(async () => globalThis.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }));
    return result.violations;
  } finally {
    await browser.close();
  }
}

/** Runs every step and puts them in one report. The check passes when no step failed or couldn't run. */
export async function check(root, options = {}) {
  root = resolve(root);
  const steps = [];
  if (!options.skip?.includes('lint')) steps.push(await lintStep(root, options));
  if (!options.skip?.includes('types')) steps.push(typesStep(root, options));
  if (!options.skip?.includes('accessibility')) steps.push(await accessibilityStep(root, options));
  const passed = steps.every((s) => s.status === PASS || s.status === SKIPPED);
  return { tool: 'hooklink check', version: 1, root, strict: Boolean(options.strict), passed, steps };
}

const MARK = { [PASS]: 'PASS', [FAIL]: 'FAIL', [NOT_RUN]: 'NOT RUN', [SKIPPED]: 'SKIP' };

/** The report as text for a terminal or a pull request comment. */
export function formatReport(report, { limit = 50 } = {}) {
  const out = [`hooklink check: ${report.passed ? 'passed' : 'failed'}`, ''];
  for (const step of report.steps) {
    out.push(`${MARK[step.status].padEnd(7)} ${step.name}: ${step.summary}`);
    for (const p of (step.problems ?? []).slice(0, limit)) out.push(`        ${p.file}${p.line ? `:${p.line}:${p.column}` : ''} ${p.severity} ${p.rule}: ${p.message}`);
    if ((step.problems?.length ?? 0) > limit) out.push(`        and ${step.problems.length - limit} more`);
  }
  return out.join('\n');
}


const ICON = { [PASS]: 'Pass', [FAIL]: 'Fail', [NOT_RUN]: 'Not run', [SKIPPED]: 'Skipped' };
const cell = (text) => String(text).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

/** The report as Markdown, for a pull request comment or a job summary. Problems sit in code blocks, as text. */
export function formatMarkdown(report, { limit = 50, marker = '' } = {}) {
  const out = [];
  if (marker) out.push(marker);
  out.push(`### Hooklink check ${report.passed ? 'passed' : 'failed'}`, '', '| Step | Result | Summary |', '| --- | --- | --- |');
  for (const step of report.steps) out.push(`| ${step.name} | ${ICON[step.status]} | ${cell(step.summary)} |`);
  for (const step of report.steps) {
    const problems = step.problems ?? [];
    if (!problems.length) continue;
    const lines = problems.slice(0, limit).map((p) => `${p.file}${p.line ? `:${p.line}:${p.column}` : ''} ${p.severity} ${p.rule}: ${p.message}`.replace(/`{3,}/g, "'''"));
    if (problems.length > limit) lines.push(`and ${problems.length - limit} more`);
    out.push('', `<details${step.status === FAIL ? ' open' : ''}><summary>${step.name}: ${problems.length} found</summary>`, '', '```text', ...lines, '```', '', '</details>');
  }
  return `${out.join('\n')}\n`;
}
