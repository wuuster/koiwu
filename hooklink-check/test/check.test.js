import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FAIL, NOT_RUN, PASS, SKIPPED, accessibilityStep, check, formatReport, lintStep, typesStep } from '../src/check.js';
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
    assert.deepEqual(lint.problems.map((p) => [p.file, p.line, p.rule]), [[join('src', 'totals.ts'), 2, 'hooklink/decimal-without-scale']]);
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
