// hooklink check: the Hooklink lint rules, a type check and an accessibility test, run on one project, with one
// pass or fail at the end. It uses the ESLint, TypeScript, typescript-eslint, Playwright and axe-core that the
// project has installed, so it adds none of them and checks with the versions the project builds with.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Each step ends as one of these. `not-run` means the step couldn't run, which fails the check. */
export const PASS = 'pass';
export const FAIL = 'fail';
export const NOT_RUN = 'not-run';
export const SKIPPED = 'skipped';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const IGNORE = new Set(['node_modules', '.git', '.next']);
// Where a package puts what it builds. Elsewhere these are folders of source, such as src/build.
const OUTPUT = new Set(['dist', 'build', 'coverage', 'out']);

/**
 * A module from the project's own node_modules (or a parent folder's, as in a workspace), or undefined when the
 * project doesn't have it. Global installs and NODE_PATH don't count, since the check is about the project.
 */
export function fromProject(root, name) {
  let base;
  let path;
  try {
    // Modules resolve to their real paths, so a project folder reached through a link is read as its real one.
    base = realpathSync(resolve(root));
    path = createRequire(join(base, 'package.json')).resolve(name);
  } catch {
    return undefined;
  }
  for (let dir = base; ; dir = dirname(dir)) {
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
  const seen = new Set();
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    // Each real folder is read once, so a link back up the tree ends.
    const real = realpathSync(dir);
    if (seen.has(real)) return;
    seen.add(real);
    const isPackage = existsSync(join(dir, 'package.json'));
    for (const entry of readdirSync(dir)) {
      if (IGNORE.has(entry) || entry.startsWith('.') || (isPackage && OUTPUT.has(entry))) continue;
      const path = join(dir, entry);
      let stat;
      try {
        stat = statSync(path);
      } catch {
        continue; // a link to nothing, or one that links to itself
      }
      if (stat.isDirectory()) walk(path);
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
  const missing = dirs.filter((dir) => !existsSync(resolve(root, dir)));
  if (missing.length) return { name: 'lint', status: NOT_RUN, summary: `No folder named ${missing.join(', ')}. Pass --src with the folders to check.` };
  const files = sourceFiles(root, dirs);
  if (!files.length) return { name: 'lint', status: NOT_RUN, summary: `No source files in ${dirs.join(', ')}. Pass --src with the folders to check.` };
  const ts = await importFromProject(root, 'typescript-eslint');
  const plugin = await loadPlugin();
  const linter = new eslint.Linter({ configType: 'flat', cwd: root });
  const parser = ts?.default?.parser ?? ts?.parser;
  const config = [
    { files: ['**/*.{js,jsx,mjs,cjs}'], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } }, sourceType: 'module' } },
    ...(parser ? [{ files: ['**/*.{ts,tsx,mts,cts}'], languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } } }] : []),
    { files: ['**/*'], ...(strict ? plugin.configs.strict : plugin.configs.recommended), settings: { hooklink: { stylesheets } } },
  ];
  const problems = [];
  const typed = [];
  const unread = [];
  let skipped = 0;
  let silenced = 0;
  for (const file of files) {
    if (/\.[cm]?tsx?$/.test(file) && !parser) {
      skipped++;
      continue;
    }
    if (/\.[cm]?tsx?$/.test(file)) typed.push(file);
    // Forward slashes on every OS, as TypeScript prints them.
    const name = relative(root, file).split(sep).join('/');
    // ESLint only lints what is inside the folder it runs in, so a file outside is linted under a name inside it.
    const inside = name.replace(/^(?:[A-Za-z]:)?\//, '__outside__/').replace(/\.\.\//g, '__up__/');
    const messages = linter.verify(readFileSync(file, 'utf8'), config, inside);
    if (messages.some((m) => !m.ruleId && !m.fatal && m.message.startsWith('No matching configuration'))) unread.push(name);
    silenced += linter.getSuppressedMessages().filter((m) => m.ruleId?.startsWith('hooklink/')).length;
    for (const m of messages) {
      // Only the Hooklink rules and files that can't be read; the project's own lint runs its other rules.
      if (m.ruleId ? !m.ruleId.startsWith('hooklink/') : !m.fatal) continue;
      problems.push({ file: name, line: m.line, column: m.column, rule: m.ruleId ?? 'parse', severity: m.severity === 2 ? 'error' : 'warning', message: m.message });
    }
  }
  const errors = problems.filter((p) => p.severity === 'error').length;
  const warnings = problems.length - errors;
  const checked = files.length - skipped - unread.length;
  const notes = [
    skipped && `${count(skipped, 'TypeScript file was', 'TypeScript files were')} left out because typescript-eslint is not installed.`,
    unread.length && `${count(unread.length, 'file')} could not be linted, such as ${unread[0]}.`,
    silenced && `${count(silenced, 'finding is', 'findings are')} turned off by eslint-disable comments.`,
  ].filter(Boolean);
  return {
    name: 'lint',
    status: errors ? FAIL : skipped || unread.length ? NOT_RUN : PASS,
    summary: [`${count(checked, 'file')} checked: ${count(errors, 'error')}, ${count(warnings, 'warning')}.`, ...notes].join(' '),
    problems,
    typed,
  };
}

/**
 * The tsconfig and every config it references: those to run tsc on, with their resolved options and files, and
 * those that name no files, so that nothing of theirs is checked. A solution config, such as Vite's root
 * tsconfig.json, has no "include" or "files" entries and only references others, which is as it should be.
 */
function configsOf(ts, first) {
  const found = [];
  const empty = [];
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const json = existsSync(file) ? ts.readConfigFile(file, ts.sys.readFile) : { error: true };
    // tsc reports a file that is missing, and what is wrong with one that can't be read.
    if (json.error) return void found.push({ file, options: {}, fileNames: [] });
    const parsed = ts.parseJsonConfigFileContent(json.config, ts.sys, dirname(file), undefined, file);
    const references = parsed.projectReferences ?? [];
    // Errors other than "there are no inputs" are tsc's to report, even when they leave the config without files.
    if (parsed.fileNames.length || parsed.errors.some((e) => e.code !== 18002 && e.code !== 18003)) found.push({ file, options: parsed.options, fileNames: parsed.fileNames });
    // `parsed.raw` has what an "extends" brings in too.
    else if (parsed.raw?.include?.length || parsed.raw?.files?.length || !references.length) empty.push(file);
    for (const reference of references) visit(resolve(ts.resolveProjectReferencePath(reference)));
  };
  visit(first);
  return { found, empty };
}

/** Whether the file turns type checking off for itself, with `// @ts-nocheck` above its code. */
function turnsOffChecking(ts, file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return false;
  }
  let off = false;
  // As TypeScript reads it: a line comment before the code, and the last of @ts-check and @ts-nocheck counts.
  for (const { pos, end } of ts.getLeadingCommentRanges(text, 0) ?? []) {
    const pragma = /^\/\/\/?\s*@(ts-check|ts-nocheck)(?![^\s:])/i.exec(text.slice(pos, end))?.[1];
    if (pragma) off = pragma.toLowerCase() === 'ts-nocheck';
  }
  return off;
}

const realPath = (file) => {
  try {
    return realpathSync.native(file);
  } catch {
    return resolve(file);
  }
};

/**
 * The project's own TypeScript, run with its tsconfig (and the ones it references) and nothing written. `linted` is
 * the TypeScript files the lint step read, so that any the type check did not reach can be named.
 */
export function typesStep(root, { project: named, linted = [] } = {}) {
  const project = named ?? 'tsconfig.json';
  const config = resolve(root, project);
  if (!existsSync(config)) {
    // Only the default may be absent: one that was asked for is a mistake to report, not a step to skip.
    return named === undefined
      ? { name: 'types', status: SKIPPED, summary: `No ${project}, so there is nothing to type check.` }
      : { name: 'types', status: NOT_RUN, summary: `There is no ${project}, so nothing was type checked.` };
  }
  const tsc = fromProject(root, 'typescript/bin/tsc');
  if (!tsc) return { name: 'types', status: NOT_RUN, summary: 'TypeScript is not installed in this project, though it has a tsconfig. Install typescript as a dev dependency.' };
  const ts = createRequire(join(resolve(root), 'package.json'))('typescript');
  const { found: configs, empty } = configsOf(ts, config);
  if (!configs.length) return { name: 'types', status: NOT_RUN, summary: `${project} and what it references name no files, so nothing was type checked.` };
  const pathsOf = (files) => files.map((file) => relative(resolve(root), file).split(sep).join('/')).join(', ');
  const lines = new Set();
  const reached = new Set();
  let stopped;
  // An incremental or composite project would leave a .tsbuildinfo file behind, so it is written to a temporary
  // folder instead.
  const temporary = mkdtempSync(join(tmpdir(), 'hooklink-tsc-'));
  try {
    configs.forEach(({ file, options }, i) => {
      const args = [
        tsc,
        '--noEmit',
        '--pretty',
        'false',
        '--listFiles',
        // With noCheck, tsc reports no type errors at all, so it is turned back off.
        ...(options.noCheck ? ['--noCheck', 'false'] : []),
        ...(options.incremental || options.composite ? ['--tsBuildInfoFile', join(temporary, `${i}.tsbuildinfo`)] : []),
        '-p',
        file,
      ];
      const run = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      const output = `${run.stdout}${run.stderr}`.split(/\r?\n/);
      const found = output.filter((l) => /error TS\d+/.test(l));
      for (const line of found) lines.add(line);
      // --listFiles prints each file the project takes in, as a full path on its own line.
      const rest = output.filter((l) => l && !found.includes(l) && !(isAbsolute(l) && existsSync(l)));
      for (const line of output) if (isAbsolute(line) && existsSync(line)) reached.add(realPath(line));
      if (run.status !== 0 && !found.length) stopped ??= `tsc stopped with code ${run.status}: ${(rest.join('\n') || String(run.error ?? '')).trim().slice(0, 300)}`;
    });
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
  const problems = [...lines].map((l) => {
    const m = /^(.*?)\((\d+),(\d+)\): error (TS\d+): (.*?)\r?$/.exec(l);
    return m ? { file: m[1], line: Number(m[2]), column: Number(m[3]), rule: m[4], severity: 'error', message: m[5] } : { file: '', line: 0, column: 0, rule: 'tsc', severity: 'error', message: l.trim() };
  });
  if (stopped && !problems.length) return { name: 'types', status: FAIL, summary: stopped };
  // A referenced project that has not been built leaves the others unchecked, which is not a type error.
  if (problems.length && problems.every((p) => p.rule === 'TS6305')) {
    return { name: 'types', status: NOT_RUN, summary: 'Some referenced projects must be built first (tsc -b), so the types could not be checked.' };
  }
  const unchecking = configs.filter((c) => c.options.noCheck).map((c) => c.file);
  const unchecked = new Set(configs.flatMap((c) => c.fileNames).filter((file) => turnsOffChecking(ts, file))).size;
  // Lint and type check can cover different folders, such as another package's in a workspace.
  const outside = linted.filter((file) => !reached.has(realPath(file)));
  const notes = [
    empty.length && `${pathsOf(empty)} ${empty.length === 1 ? 'names' : 'name'} no files, so not everything was type checked. Fix "include" or "files" there.`,
    unchecking.length && `noCheck in ${pathsOf(unchecking)} was turned off for this check.`,
    unchecked && `${count(unchecked, 'file turns', 'files turn')} type checking off with // @ts-nocheck.`,
    outside.length && `${count(outside.length, 'linted TypeScript file is', 'linted TypeScript files are')} in no tsconfig that was checked, such as ${pathsOf(outside.slice(0, 1))}.`,
  ].filter(Boolean);
  return {
    name: 'types',
    status: problems.length ? FAIL : empty.length ? NOT_RUN : PASS,
    summary: [problems.length ? `${count(problems.length, 'type error')}.` : empty.length ? '' : 'No type errors.', ...notes].filter(Boolean).join(' '),
    problems,
  };
}

/**
 * axe-core in a real browser on a page of the running app, through the project's Playwright. Serious and critical
 * violations fail the step, and so does an uncaught error on the page. Other violations are listed as warnings, and
 * fail it too with `strict`.
 */
export async function accessibilityStep(root, { url, open = openWithPlaywright, strict = false } = {}) {
  if (!url) return { name: 'accessibility', status: SKIPPED, summary: 'No page to test. Pass --url with a page of the running app, such as http://localhost:5173.' };
  const axe = fromProject(root, 'axe-core/axe.min.js');
  if (!axe) return { name: 'accessibility', status: NOT_RUN, summary: 'axe-core is not installed in this project. Install axe-core as a dev dependency.' };
  let violations;
  // What the page threw and nothing caught, which `open` fills in.
  const thrown = [];
  try {
    violations = await open(root, url, axe, thrown);
  } catch (error) {
    return { name: 'accessibility', status: NOT_RUN, summary: `The page could not be tested: ${String(error?.message ?? error).trim().split('\n')[0]}` };
  }
  const problems = violations.flatMap((v) =>
    v.nodes.map((n) => ({ file: url, line: 0, column: 0, rule: v.id, severity: v.impact === 'serious' || v.impact === 'critical' ? 'error' : 'warning', message: `${v.help} (${v.impact}): ${n.target.join(' ')}` })),
  );
  if (strict) for (const p of problems) p.severity = 'error';
  const errors = problems.filter((p) => p.severity === 'error').length;
  // An app that crashed can still show a fallback that passes axe, so what it threw is reported too.
  const crashes = [...new Set(thrown)].slice(0, 10).map((message) => ({ file: url, line: 0, column: 0, rule: 'page-error', severity: 'error', message }));
  return {
    name: 'accessibility',
    status: errors || crashes.length ? FAIL : PASS,
    summary: [crashes.length && `${count(crashes.length, 'uncaught error')} on the page.`, `${errors} serious or critical, ${problems.length - errors} other.`].filter(Boolean).join(' '),
    problems: [...crashes, ...problems],
  };
}

async function openWithPlaywright(root, url, axePath, thrown) {
  const playwright = await importFromProject(root, 'playwright');
  if (!playwright) throw new Error('Playwright is not installed in this project. Install playwright as a dev dependency.');
  const chromium = playwright.chromium ?? playwright.default?.chromium;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.on('pageerror', (error) => thrown.push(String(error.message).split('\n')[0]));
    const response = await page.goto(url, { waitUntil: 'networkidle' });
    // axe finds nothing wrong on an error page, or on an app that crashed and shows nothing.
    if (response && response.status() >= 400) throw new Error(`It answered with status ${response.status()}.`);
    if (await page.evaluate(() => Boolean(document.querySelector('vite-error-overlay')))) throw new Error('The dev server is showing an error on it.');
    // Something a person can see: text, or a picture or a control that isn't hidden. An image that failed to load
    // takes up no space and still counts; anything else must, unlike a hidden input or a sheet of SVG symbols.
    const blank = await page.evaluate(() => {
      const visible = (element) => {
        const box = element.getBoundingClientRect();
        return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && (element.tagName === 'IMG' || (box.width > 1 && box.height > 1));
      };
      return !document.body?.innerText.trim() && ![...document.body.querySelectorAll('img, svg, canvas, video, iframe, input, button, select, textarea')].some(visible);
    });
    if (blank) throw new Error(thrown.length ? `It shows nothing, after this error: ${thrown[0]}` : 'It shows nothing.');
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
  let linted = [];
  if (!options.skip?.includes('lint')) {
    const { typed, ...step } = await lintStep(root, options);
    linted = typed ?? [];
    steps.push(step);
  }
  if (!options.skip?.includes('types')) steps.push(typesStep(root, { ...options, linted }));
  if (!options.skip?.includes('accessibility')) steps.push(await accessibilityStep(root, options));
  // A check in which no step ran has checked nothing, so it doesn't pass.
  const passed = steps.some((s) => s.status === PASS) && steps.every((s) => s.status === PASS || s.status === SKIPPED);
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
// In a table cell, a name such as @ts-nocheck is put in code: written bare, GitHub would notify the user of that name.
const cell = (text) =>
  String(text).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').replace(/(?<![\w`])@[\w-]+(?:\/[\w.-]*[\w-])?/g, '`$&`');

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
