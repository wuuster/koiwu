// Turns the Hooklink lint rules on in a project's ESLint config. Only the flat config (eslint.config.*) is edited,
// and only by adding one import and one entry at the end of the exported list. Anything init can't edit safely,
// such as an older .eslintrc file or a config built some other way, gets the lines to add printed instead.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PLUGIN = '@koiwu/eslint-plugin-hooklink';
/**
 * True from Hooklink 1.6, which publishes the plugin. While false, init only turns the rules on in a project that
 * already has the plugin: installing it would fail, and a config that imports it would stop ESLint. The release
 * workflow checks that the plugin is on npm before it stages this package.
 */
export const PLUGIN_PUBLISHED = true;
const FLAT = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', 'eslint.config.mts', 'eslint.config.cts'];
const LEGACY = ['.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yaml', '.eslintrc.yml'];

export const HOW_TO = `import hooklink from '${PLUGIN}';\n\nexport default [\n  // ...the configs you have\n  hooklink.configs.recommended,\n];`;

/** Where `text[open]` is an opening bracket, the index of its closing bracket, skipping strings and comments. */
export function closing(text, open) {
  const pairs = { '[': ']', '(': ')', '{': '}' };
  const stack = [];
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '/') {
      i = text.indexOf('\n', i);
      if (i < 0) return -1;
    } else if (c === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i + 2) + 1;
      if (i <= 0) return -1;
    } else if (c === '"' || c === "'" || c === '`') {
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++;
    } else if (pairs[c]) stack.push(pairs[c]);
    else if (c === ']' || c === ')' || c === '}') {
      if (stack.pop() !== c) return -1;
      if (!stack.length) return i;
    }
  }
  return -1;
}

/** The index of the last character in `text` that isn't space or a comment, or -1. */
export function lastSignificant(text) {
  let last = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '/') {
      const nl = text.indexOf('\n', i);
      if (nl < 0) break;
      i = nl;
    } else if (c === '/' && text[i + 1] === '*') {
      const endAt = text.indexOf('*/', i + 2);
      if (endAt < 0) break;
      i = endAt + 1;
    } else if (c === '"' || c === "'" || c === '`') {
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++;
      last = i;
    } else if (!/\s/.test(c)) last = i;
  }
  return last;
}

/**
 * The config with the Hooklink rules added, or `{ manual }` with the reason it can't be edited. Handles
 * `export default [...]` and `export default someConfig(...)` (defineConfig, tseslint.config and the like).
 */
export function withPlugin(text) {
  if (text.includes(PLUGIN)) return { text };
  const exported = /export\s+default\s+/.exec(text);
  if (!exported) return { manual: 'it has no export default, so it may be CommonJS or built another way' };
  let at = exported.index + exported[0].length;
  if (text[at] !== '[') {
    const call = /^[\w$.]+\s*\(/.exec(text.slice(at));
    if (!call) return { manual: 'its export default is not a list or a call such as defineConfig(...)' };
    at += call[0].length - 1;
  }
  const end = closing(text, at);
  if (end < 0) return { manual: "its export default couldn't be read" };
  const inside = text.slice(at + 1, end);
  const indent = /\n([ \t]+)\S/.exec(inside)?.[1] ?? '  ';
  const body = inside.replace(/\s*$/, '');
  const last = lastSignificant(body);
  // A comma goes right after the last entry, before any comment that ends its line.
  const withComma = last < 0 || body[last] === ',' ? body : `${body.slice(0, last + 1)},${body.slice(last + 1)}`;
  const entry = `${withComma}\n${indent}hooklink.configs.recommended,\n`;
  let next = text.slice(0, at + 1) + entry + text.slice(end);
  // The import goes after the last import, or at the top.
  const imports = [...next.matchAll(/^import\s[^;]*?from\s+['"][^'"]+['"];?[^\n]*$|^import\s+['"][^'"]+['"];?[^\n]*$/gm)];
  const line = `import hooklink from '${PLUGIN}';\n`;
  if (imports.length) {
    const last = imports.at(-1);
    const pos = last.index + last[0].length + 1;
    next = next.slice(0, pos) + line + next.slice(pos);
  } else next = line + next;
  return { text: next };
}

/** What init should do with the project's ESLint setup. */
export function eslintPlan(root, pkg) {
  const flat = FLAT.find((f) => existsSync(join(root, f)));
  if (flat) {
    const before = readFileSync(join(root, flat), 'utf8');
    if (flat.endsWith('.cjs') || flat.endsWith('.cts')) return { kind: 'manual', file: flat, before, reason: 'it is CommonJS', how: HOW_TO };
    const result = withPlugin(before);
    if (result.manual) return { kind: 'manual', file: flat, before, reason: result.manual, how: HOW_TO };
    return { kind: 'edit', file: flat, before, after: result.text };
  }
  const legacy = LEGACY.find((f) => existsSync(join(root, f))) ?? (pkg.eslintConfig ? 'package.json (eslintConfig)' : undefined);
  if (legacy) return { kind: 'manual', file: legacy, reason: 'it uses the older .eslintrc format, which init does not edit', how: "Move to eslint.config.js (ESLint 9 and later), then add:\n\n" + HOW_TO };
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  if (!deps.eslint) return { kind: 'none' };
  return { kind: 'manual', file: 'eslint.config.js', reason: 'ESLint is installed but there is no config file for it', how: HOW_TO };
}
