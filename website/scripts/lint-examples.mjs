// Runs every example on the Lint rules page through the plugin: the wrong one must be reported by its own rule, the
// right one by none. Needs the packages built, since some rules read their specs.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import hooklink from '../../eslint-plugin-hooklink/src/index.js';

const { outputFiles } = await build({ entryPoints: ['src/lintRules.ts'], bundle: true, write: false, format: 'esm' });
const { lintRules } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const known = Object.keys(hooklink.rules);
const problems = [];
if (lintRules.length !== known.length || !lintRules.every((rule) => known.includes(rule.name))) problems.push('the page and the plugin list different rules');
for (const { name, level } of lintRules) {
  const entry = hooklink.configs.recommended.rules['hooklink/' + name];
  const set = Array.isArray(entry) ? entry[0] : entry;
  if (!(level === 'error' ? ['error', 2] : ['warn', 1]).includes(set)) problems.push(`${name}: the page says ${level}, the preset says ${set}`);
}

/** The examples leave out the imports and the component around them, to stay short. */
const IMPORTS = `import { useEffect } from 'react';
import { inspector, useDebounce, useInterval, useWindowSize } from '@koiwu/react-hooklink';
import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { StateSwitch } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';
import { useStreamAnnouncer } from '@koiwu/react-hooklink-ai';
`;
function whole(code) {
  if (/^import /.test(code)) return code;
  if (/^\/\/ app\//.test(code)) {
    const body = code.replace(/^.*\n/, '');
    const needs = "import { useWindowSize } from '@koiwu/react-hooklink';\n";
    return body.startsWith("'use client'") ? body.replace("'use client';\n", "'use client';\n" + needs) : needs + body;
  }
  if (code.startsWith('<')) return `${IMPORTS}export const view = ${code};`;
  if (/^(?:if \(import|inspector)/.test(code)) return IMPORTS + code;
  return `${IMPORTS}export function Example({ files, stats, text, setQuery, tick, status }) {\n${code}\n}`;
}

const root = resolve('..');
const eslint = new ESLint({
  cwd: root,
  overrideConfigFile: true,
  overrideConfig: [
    { files: ['**/*.tsx'], languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } },
    { files: ['**/*.tsx'], ...hooklink.configs.strict },
  ],
});
const scratch = mkdtempSync(join(resolve('.generated'), 'lint-'));
try {
  for (const rule of lintRules) {
    for (const side of ['wrong', 'right']) {
      const code = whole(rule[side]);
      const where = /^\/\/ (app\/\S+)/.exec(rule[side])?.[1] ?? 'Example.tsx';
      const [result] = await eslint.lintText(code, { filePath: join(scratch, where) });
      const broken = result.messages.find((message) => message.fatal);
      if (broken) problems.push(`${rule.name}, ${side}: does not parse: ${broken.message}`);
      const found = result.messages.map((message) => message.ruleId).filter(Boolean);
      // Nothing is deprecated yet, so there is nothing for this rule to find.
      const expected = side === 'wrong' && rule.name !== 'no-deprecated' ? ['hooklink/' + rule.name] : [];
      if (JSON.stringify([...new Set(found)]) !== JSON.stringify(expected)) problems.push(`${rule.name}, ${side}: expected ${expected.join() || 'nothing'}, got ${found.join() || 'nothing'}`);
    }
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
// Both configs on the page, each saved as a file of its own and used to lint a file.
const { outputFiles: [pages] } = await build({ entryPoints: ['src/toolGuides.ts'], bundle: true, write: false, format: 'esm' });
const { eslintConfig, eslintStyles } = await import('data:text/javascript;base64,' + Buffer.from(pages.contents).toString('base64'));
const own = mkdtempSync(join(resolve('.generated'), 'config-'));
// As if it were installed there.
mkdirSync(join(own, 'node_modules', '@koiwu'), { recursive: true });
symlinkSync(resolve('../eslint-plugin-hooklink'), join(own, 'node_modules', '@koiwu', 'eslint-plugin-hooklink'), 'dir');
try {
  const lint = async (name, code) => {
    writeFileSync(join(own, name), code);
    const [result] = await new ESLint({ cwd: own, overrideConfigFile: join(own, name) }).lintText("import { TextField } from '@koiwu/react-hooklink-ui/forms';\nexport const Field = TextField;\n", { filePath: join(own, 'Field.js') });
    return result.messages.map((message) => message.ruleId ?? message.message);
  };
  const plain = await lint('plain.config.mjs', eslintConfig);
  if (plain.join() !== 'hooklink/missing-stylesheet') problems.push(`the config: expected the stylesheet rule, got ${plain.join() || 'nothing'}`);
  const styled = await lint('styles.config.mjs', eslintStyles);
  if (styled.length) problems.push(`the config with stylesheets: got ${styled.join()}`);
} catch (error) {
  problems.push(`a config on the page doesn't run: ${error.message}`);
} finally {
  rmSync(own, { recursive: true, force: true });
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Checked ${lintRules.length} lint rules: every wrong example is reported, every right one passes, and both configs run.`);
