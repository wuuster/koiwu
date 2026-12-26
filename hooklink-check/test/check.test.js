import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FAIL, NOT_RUN, PASS, SKIPPED, accessibilityStep, check, formatMarkdown, formatReport, fromProject, lintStep, typesStep } from '../src/check.js';
import { parseArgs } from '../src/cli.js';

const fixture = (name) => fileURLToPath(new URL(`fixtures/${name}`, import.meta.url));
const cli = fileURLToPath(new URL('../src/cli.js', import.meta.url));

describe('hooklink check', () => {
  it('passes a project with no Hooklink mistakes and no type errors', async () => {
    const report = await check(fixture('good'));
    assert.equal(report.passed, true);
    assert.deepEqual(report.steps.map((s) => [s.name, s.status]), [['lint', PASS], ['types', PASS], ['accessibility', SKIPPED]]);
  });

  it('fails a project with a Hooklink mistake and a type error, and says where each is', async () => {
    const report = await check(fixture('bad'));
    assert.equal(report.passed, false);
    const lint = report.steps.find((s) => s.name === 'lint');
    const types = report.steps.find((s) => s.name === 'types');
    assert.equal(lint.status, FAIL);
    assert.deepEqual(lint.problems.map((p) => [p.file, p.line, p.rule]), [['src/totals.ts', 2, 'hooklink/decimal-without-scale']]);
    assert.equal(types.status, FAIL);
    assert.equal(types.problems.length, 1);
    assert.equal(types.problems[0].rule, 'TS2322');
    assert.equal(types.problems[0].line, 4);
  });

  it('passes with warnings, and fails on them with strict', async () => {
    const report = await check(fixture('warn'), { skip: ['accessibility'] });
    const lint = report.steps.find((s) => s.name === 'lint');
    assert.equal(report.passed, true, JSON.stringify(lint));
    assert.deepEqual(lint.problems.map((p) => [p.rule, p.severity]), [['hooklink/prefer-built-in-hook', 'warning']]);
    const strict = await check(fixture('warn'), { skip: ['accessibility'], strict: true });
    assert.equal(strict.passed, false);
    assert.equal(strict.steps.find((s) => s.name === 'lint').problems[0].severity, 'error');
  });

  it('reports a step it cannot run as not run, which fails the check', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hooklink-check-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'package.json'), '{"name":"empty","private":true}');
    writeFileSync(join(dir, 'tsconfig.json'), '{}');
    writeFileSync(join(dir, 'src', 'a.js'), 'export const a = 1;\n');
    assert.equal((await lintStep(dir)).status, NOT_RUN);
    assert.equal(typesStep(dir).status, NOT_RUN);
    assert.equal((await accessibilityStep(dir, { url: 'http://localhost:1' })).status, NOT_RUN);
    assert.equal((await check(dir)).passed, false);
  });

  it('fails the accessibility step on serious violations only', async () => {
    const root = fixture('good');
    const open = async () => [
      { id: 'color-contrast', impact: 'serious', help: 'Elements must meet minimum color contrast ratio thresholds', nodes: [{ target: ['.total'] }] },
      { id: 'region', impact: 'moderate', help: 'All page content should be contained by landmarks', nodes: [{ target: ['p'] }] },
    ];
    const step = await accessibilityStep(root, { url: 'http://localhost:5173', open });
    assert.equal(step.status, FAIL);
    assert.equal(step.summary, '1 serious or critical, 1 other.');
    const mild = await accessibilityStep(root, { url: 'http://localhost:5173', open: async () => [(await open())[1]] });
    assert.equal(mild.status, PASS);
    assert.equal((await accessibilityStep(root, { url: 'http://localhost:5173', open: async () => [(await open())[1]], strict: true })).status, FAIL);
  });

  it('prints a report that names each step and problem', async () => {
    const text = formatReport(await check(fixture('bad')));
    assert.match(text, /^hooklink check: failed/);
    assert.match(text, /FAIL {4}lint: 1 file checked: 1 error, 0 warnings\./);
    assert.match(text, /src\/totals\.ts:2:\d+ error hooklink\/decimal-without-scale/);
    assert.match(text, /SKIP {4}accessibility/);
  });
});

// A real browser, where one is installed (CI installs Chromium for this test).
const hasBrowser = await (async () => {
  try {
    const { chromium } = await import('playwright');
    await (await chromium.launch()).close();
    return true;
  } catch {
    return false;
  }
})();

it('tests a page with axe-core in a real browser', { skip: !hasBrowser && 'no browser installed' }, async () => {
  const page = 'data:text/html,<!doctype html><html lang="en"><title>t</title><main><img src="x.png"></main></html>';
  const step = await accessibilityStep(fixture('good'), { url: page });
  assert.equal(step.status, FAIL);
  assert.ok(step.problems.some((p) => p.rule === 'image-alt'), step.summary);
});

it('does not pass an error page, a page that shows nothing, or one that crashed', { skip: !hasBrowser && 'no browser installed' }, async (t) => {
  const server = createServer((request, response) => {
    response.writeHead(request.url === '/gone' ? 404 : 200, { 'content-type': 'text/html' });
    const page = {
      '/gone': '<main><h1>Not found</h1></main>',
      '/crashed': '<div id="root"></div><script>throw new Error("boom")</script>',
      '/overlay': '<h1>My app</h1><vite-error-overlay></vite-error-overlay>',
      '/hidden': '<input type="hidden" name="token"><button style="display:none">Save</button><svg style="visibility:hidden" width="20" height="20"></svg><svg width="0" height="0"><symbol id="i"></symbol></svg>',
      '/fallback': '<main><h1>Something went wrong</h1></main><script>throw new Error("boom")</script>',
      '/error-text': '<main><h1>Error: no results</h1></main>',
      '/picture': '<main><svg role="img" aria-label="Chart" width="200" height="100"><rect width="200" height="100"/></svg></main>',
    }[request.url];
    response.end(`<!doctype html><html lang="en"><title>t</title><body>${page}</body></html>`);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const at = (path) => accessibilityStep(fixture('good'), { url: `http://127.0.0.1:${server.address().port}${path}` });
  for (const [path, reason] of [['/gone', /status 404/], ['/crashed', /shows nothing, after this error: boom/], ['/overlay', /dev server is showing an error/], ['/hidden', /It shows nothing\./]]) {
    const step = await at(path);
    assert.equal(step.status, NOT_RUN, step.summary);
    assert.match(step.summary, reason);
  }
  const crashed = await at('/fallback');
  assert.equal(crashed.status, FAIL, crashed.summary);
  assert.match(crashed.summary, /^1 uncaught error on the page\./);
  assert.deepEqual([crashed.problems[0].rule, crashed.problems[0].message], ['page-error', 'boom']);
  // A page that only says something failed is still a page to test.
  for (const path of ['/error-text', '/picture']) {
    const step = await at(path);
    assert.equal(step.status, PASS, `${path}: ${step.summary}`);
  }
});

describe('the command', () => {
  it('reads its options', () => {
    assert.deepEqual(parseArgs(['app', '--src', 'src,lib', '--url', 'http://localhost:3000', '--stylesheet', '@koiwu/react-hooklink-ui/forms.css', '--skip', 'types', '--json', '--strict']), {
      root: 'app',
      options: { dirs: ['src', 'lib'], url: 'http://localhost:3000', stylesheets: ['@koiwu/react-hooklink-ui/forms.css'], skip: ['types'], json: true, strict: true },
    });
    assert.throws(() => parseArgs(['--skip', 'tests']), /There is no step "tests"/);
    assert.throws(() => parseArgs(['--url']), /--url needs a value/);
  });

  it('exits 0 when the check passes, 1 when it fails and 2 for a wrong option', () => {
    assert.equal(spawnSync(process.execPath, [cli, fixture('good')]).status, 0);
    const bad = spawnSync(process.execPath, [cli, fixture('bad'), '--json'], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.equal(JSON.parse(bad.stdout).passed, false);
    assert.equal(spawnSync(process.execPath, [cli, '--nope']).status, 2);
  });
});

describe('hooklink check does not pass what it has not checked', () => {
  // Inside this package, so the fixtures' tools are the repository's.
  const project = (t, files) => {
    const dir = mkdtempSync(join(fixture('.'), 'tmp-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    for (const [file, text] of Object.entries({ 'package.json': '{"name":"tmp","private":true,"type":"module"}', ...files })) {
      mkdirSync(join(dir, file, '..'), { recursive: true });
      writeFileSync(join(dir, file), text);
    }
    return dir;
  };

  it('type checks the configs a tsconfig references', (t) => {
    const dir = project(t, {
      'tsconfig.json': '{"files":[],"references":[{"path":"./tsconfig.app.json"}]}',
      'tsconfig.app.json': '{"compilerOptions":{"strict":true,"types":[]},"include":["src"]}',
      'src/bad.ts': "export const n: number = 'no';\n",
    });
    const step = typesStep(dir);
    assert.equal(step.status, FAIL);
    assert.equal(step.problems[0].rule, 'TS2322');
  });

  it('type checks a referenced config that sets noCheck, and says so', (t) => {
    const dir = project(t, {
      'tsconfig.json': '{"files":[],"references":[{"path":"./tsconfig.app.json"}]}',
      'tsconfig.app.json': '{"compilerOptions":{"strict":true,"noCheck":true,"types":[]},"include":["src"]}',
      'src/bad.ts': "export const n: number = 'no';\n",
    });
    const step = typesStep(dir);
    assert.equal(step.status, FAIL, step.summary);
    assert.equal(step.problems[0].rule, 'TS2322');
    assert.match(step.summary, /noCheck in tsconfig\.app\.json was turned off/);
  });

  it('says not run when a referenced config names no files, and notes files that are not checked', (t) => {
    const dir = project(t, {
      'tsconfig.json': '{"files":[],"references":[{"path":"./tsconfig.app.json"},{"path":"./tsconfig.node.json"}]}',
      'tsconfig.app.json': '{"compilerOptions":{"types":[]},"include":["scr"]}',
      'tsconfig.node.json': '{"compilerOptions":{"types":[]},"include":["vite.config.ts"]}',
      'vite.config.ts': "// @ts-nocheck\nexport const port: number = 'no';\n",
      'src/bad.ts': "export const n: number = 'no';\n",
    });
    const step = typesStep(dir);
    assert.equal(step.status, NOT_RUN, step.summary);
    assert.match(step.summary, /^tsconfig\.app\.json names no files/);
    assert.match(step.summary, /1 file turns type checking off with \/\/ @ts-nocheck\./);
  });

  it('passes a solution config with empty "files" and "include", and writes no build info', (t) => {
    const dir = project(t, {
      'tsconfig.json': '{"files":[],"include":[],"references":[{"path":"./tsconfig.app.json"},{"path":"./tsconfig.node.json"}]}',
      'tsconfig.app.json': '{"compilerOptions":{"composite":true,"types":[]},"include":["src"]}',
      'tsconfig.node.json': '{"compilerOptions":{"incremental":true,"types":[]},"include":["vite.config.ts"]}',
      'vite.config.ts': 'export const port = 1;\n',
      'src/a.ts': 'export const n = 1;\n',
    });
    const step = typesStep(dir);
    assert.equal(step.status, PASS, step.summary);
    assert.equal(step.summary, 'No type errors.');
    assert.deepEqual(readdirSync(dir).filter((name) => name.endsWith('.tsbuildinfo')), []);
  });

  it('says not run when an inherited "include" matches no files', (t) => {
    const dir = project(t, {
      'tsconfig.json': '{"extends":"./base.json","references":[{"path":"./tsconfig.app.json"}]}',
      'base.json': '{"include":["nothing"]}',
      'tsconfig.app.json': '{"compilerOptions":{"types":[]},"include":["src"]}',
      'src/a.ts': 'export const n = 1;\n',
    });
    assert.equal(typesStep(dir).status, NOT_RUN);
  });

  it('names a linted file that no tsconfig takes in', async (t) => {
    const dir = project(t, {
      'tsconfig.json': '{"compilerOptions":{"types":[]},"include":["src"]}',
      'src/a.ts': 'export const n = 1;\n',
      'packages/ui/src/bad.ts': "export const n: number = 'no';\n",
    });
    const report = await check(dir, { dirs: ['src', 'packages/ui/src'], skip: ['accessibility'] });
    const types = report.steps.find((s) => s.name === 'types');
    assert.equal(types.status, PASS, types.summary);
    assert.match(types.summary, /1 linted TypeScript file is in no tsconfig that was checked, such as packages\/ui\/src\/bad\.ts\./);
    assert.equal(report.steps.find((s) => s.name === 'lint').typed, undefined);
  });

  it('counts // @ts-nocheck after a comment header, and not one inside the code', (t) => {
    const dir = project(t, {
      'tsconfig.json': '{"compilerOptions":{"types":[]},"include":["src"]}',
      'src/a.ts': "/* Copyright\n   Example application\n */\n// @ts-nocheck\n\nexport const n: number = 'no';\n",
      'src/b.ts': '/*\n// @ts-nocheck\n*/\nexport const b = 1;\n// @ts-nocheck\n',
    });
    assert.match(typesStep(dir).summary, /1 file turns type checking off with \/\/ @ts-nocheck\./);
  });

  it('lints src/build, and leaves out what a package builds', async (t) => {
    const bad = "import { openFile } from '@koiwu/react-hooklink-data';\nopenFile(file, { columns: { amount: 'decimal' } });\n";
    const dir = project(t, { 'src/build/plan.js': bad, 'build/out.js': bad, 'dist/out.js': bad });
    const step = await lintStep(dir, { dirs: ['.'] });
    assert.deepEqual(step.problems.map((p) => p.file), ['src/build/plan.js']);
  });

  it('lints a folder outside the project, and says what eslint-disable turned off', async (t) => {
    const bad = "import { openFile } from '@koiwu/react-hooklink-data';\nopenFile(file, { columns: { amount: 'decimal' } });\n";
    const dir = project(t, { 'app/package.json': '{"name":"app","private":true,"type":"module"}', 'app/src/a.js': `/* eslint-disable */\n${bad}`, 'shared/b.js': bad });
    const step = await lintStep(join(dir, 'app'), { dirs: ['src', '../shared'] });
    assert.equal(step.status, FAIL, step.summary);
    assert.deepEqual(step.problems.map((p) => [p.file, p.rule]), [['../shared/b.js', 'hooklink/decimal-without-scale']]);
    assert.match(step.summary, /^2 files checked.*1 finding is turned off by eslint-disable comments\./);
  });

  it('writes no @-mention into a pull request comment', () => {
    const md = formatMarkdown({ passed: false, steps: [{ name: 'types', status: NOT_RUN, summary: 'Off with // @ts-nocheck, in @acme/app.' }] });
    assert.match(md, /\| Off with \/\/ `@ts-nocheck`, in `@acme\/app`\. \|/);
  });

  it('says not run when the tsconfig names no files', (t) => {
    assert.equal(typesStep(project(t, { 'tsconfig.json': '{"files":[]}' })).status, NOT_RUN);
  });

  it('finds the installed spec when run from the folder above', async (t) => {
    const dir = project(t, {
      'node_modules/@koiwu/react-hooklink/docs/spec.json': readFileSync(new URL('../../react-hooklink/docs/spec.json', import.meta.url), 'utf8'),
      'src/a.js': "import 'react-native';\nimport { useLocalStorage } from '@koiwu/react-hooklink';\nuseLocalStorage('k', 1);\n",
    });
    const step = await lintStep(dir);
    assert.deepEqual(step.problems.map((p) => p.rule), ['hooklink/no-web-only-in-native']);
  });

  it('does not stop on a broken link or a loop, and does not pass with every step skipped', async (t) => {
    const dir = project(t, { 'src/a.js': 'export const a = 1;\n' });
    symlinkSync('..', join(dir, 'src', 'up'));
    symlinkSync('nowhere', join(dir, 'src', 'gone.js'));
    assert.equal((await lintStep(dir)).status, PASS);
    assert.equal((await check(dir, { skip: ['lint', 'types', 'accessibility'] })).passed, false);
  });
});

describe('what was asked for and is missing', () => {
  it('fails on a tsconfig or a folder named by hand that does not exist, and only skips the default one', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hooklink-check-'));
    assert.equal(typesStep(dir).status, SKIPPED);
    assert.equal(typesStep(dir, { project: 'absent.json' }).status, NOT_RUN);
    assert.equal(typesStep(dir, { project: 'tsconfig.json' }).status, NOT_RUN);
    const step = await lintStep(fixture('good'), { dirs: ['src', 'absent'] });
    assert.equal(step.status, NOT_RUN);
    assert.match(step.summary, /absent/);
    assert.equal((await check(fixture('good'), { project: 'absent.json' })).passed, false);
  });
});

describe('a project reached through a link', () => {
  it('finds the tools installed for its real folder', () => {
    const link = join(mkdtempSync(join(tmpdir(), 'hooklink-check-')), 'app');
    // A junction, so that Windows needs no special rights; elsewhere the type is ignored.
    symlinkSync(fixture('good'), link, 'junction');
    assert.ok(fromProject(link, 'eslint'), 'eslint is found');
  });
});
