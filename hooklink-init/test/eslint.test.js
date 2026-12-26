import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { closing, withPlugin } from '../src/eslint.js';
import { apply, plan } from '../src/init.js';

describe('adding the Hooklink rules to a flat config', () => {
  it('adds an import and one entry at the end of an exported list', () => {
    const before = "import js from '@eslint/js';\n\nexport default [\n  js.configs.recommended,\n  { rules: { semi: 'error' } }\n];\n";
    assert.equal(
      withPlugin(before).text,
      "import js from '@eslint/js';\nimport hooklink from '@koiwu/eslint-plugin-hooklink';\n\nexport default [\n  js.configs.recommended,\n  { rules: { semi: 'error' } },\n  hooklink.configs.recommended,\n];\n",
    );
  });

  it('adds it as the last argument of defineConfig or tseslint.config', () => {
    const before = "import tseslint from 'typescript-eslint';\nexport default tseslint.config(\n    tseslint.configs.recommended,\n    { ignores: ['dist', ')]'] }, // a comment with ) in it\n);\n";
    const after = withPlugin(before).text;
    assert.match(after, /\{ ignores: \['dist', '\)\]'\] \}, \/\/ a comment with \) in it\n {4}hooklink\.configs\.recommended,\n\);\n$/);
    assert.match(withPlugin('export default [\n  a // last\n];\n').text, /\n {2}a, \/\/ last\n {2}hooklink\.configs\.recommended,\n\];/);
    assert.match(after, /^import tseslint from 'typescript-eslint';\nimport hooklink from '@koiwu\/eslint-plugin-hooklink';\n/);
  });

  it('changes nothing when the plugin is already there', () => {
    const text = "import hooklink from '@koiwu/eslint-plugin-hooklink';\nexport default [hooklink.configs.recommended];\n";
    assert.equal(withPlugin(text).text, text);
  });

  it('leaves a config it cannot edit safely', () => {
    assert.match(withPlugin('const config = [];\nexport default config;\n').manual, /not a list or a call/);
    assert.match(withPlugin('module.exports = [];\n').manual, /no export default/);
    assert.match(withPlugin('export default [ { a: 1 }\n').manual, /couldn't be read/);
  });

  it('matches brackets past strings, templates and comments', () => {
    const text = "[ 'a]', `b]`, /* ] */ [1] ]";
    assert.equal(closing(text, 0), text.length - 1);
  });
});

describe('hooklink init and ESLint', () => {
  const published = { mcp: 'none', cursor: false, pluginPublished: true };
  const project = (files, deps = {}) => {
    const dir = mkdtempSync(join(tmpdir(), 'hooklink-init-eslint-'));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', devDependencies: deps }));
    for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text);
    return dir;
  };
  const eslintEntry = (p) => p.files.find((f) => f.file.startsWith('eslint') || f.file.startsWith('.eslintrc') || f.file.startsWith('package.json'));

  it('leaves ESLint alone while the plugin is not on npm, unless the project already has it', () => {
    const config = 'export default [\n  {},\n];\n';
    const dir = project({ 'eslint.config.js': config }, { eslint: '^10.0.0' });
    const p = plan(dir, { mcp: 'none', cursor: false, pluginPublished: false });
    assert.equal(eslintEntry(p).action, 'skip');
    assert.match(eslintEntry(p).note, /not on npm yet/);
    assert.ok(!p.install.flat().includes('@koiwu/eslint-plugin-hooklink'));
    apply(p, { run: () => ({ status: 0 }) });
    assert.equal(readFileSync(join(dir, 'eslint.config.js'), 'utf8'), config);
    const has = project({ 'eslint.config.js': config }, { eslint: '^10.0.0', '@koiwu/eslint-plugin-hooklink': 'file:../plugin' });
    const q = plan(has, { mcp: 'none', cursor: false, pluginPublished: false });
    assert.equal(eslintEntry(q).action, 'update');
    assert.ok(!q.install.flat().includes('@koiwu/eslint-plugin-hooklink'));
  });

  it('edits eslint.config.js after asking, installs the plugin, and a rerun changes nothing', () => {
    const dir = project({ 'eslint.config.js': 'export default [\n  {},\n];\n' }, { eslint: '^10.0.0' });
    const p = plan(dir, published);
    assert.equal(eslintEntry(p).action, 'update');
    assert.deepEqual(p.install.at(-1), ['npm', 'install', '--save-dev', '@koiwu/eslint-plugin-hooklink']);
    assert.match(readFileSync(join(dir, 'eslint.config.js'), 'utf8'), /^export default/);
    apply(p, { run: () => ({ status: 0 }) });
    assert.match(readFileSync(join(dir, 'eslint.config.js'), 'utf8'), /hooklink\.configs\.recommended/);
    assert.equal(eslintEntry(plan(dir, published)).action, 'unchanged');
  });

  it('prints the lines for an older .eslintrc and edits nothing', () => {
    const dir = project({ '.eslintrc.json': '{}' }, { eslint: '^8.0.0' });
    const entry = eslintEntry(plan(dir, { pluginPublished: true }));
    assert.equal(entry.action, 'manual');
    assert.match(entry.how, /hooklink\.configs\.recommended/);
    apply(plan(dir, { pluginPublished: true }), { run: () => ({ status: 0 }) });
    assert.equal(readFileSync(join(dir, '.eslintrc.json'), 'utf8'), '{}');
  });

  it('says so and installs nothing for lint when the project has no ESLint', () => {
    const p = plan(project({}));
    assert.equal(eslintEntry(p).action, 'skip');
    assert.ok(!p.install.flat().includes('@koiwu/eslint-plugin-hooklink'));
  });
});
