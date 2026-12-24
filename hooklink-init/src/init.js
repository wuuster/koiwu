// hooklink init: sets a project up so coding agents reach for Hooklink. It plans every change first, then writes
// only what the plan shows. Files it shares with the project (AGENTS.md, CLAUDE.md, .mcp.json, .cursor/mcp.json)
// get one marked block or one "hooklink" server entry; everything else in them is kept. Running it again changes
// nothing unless Hooklink's part is out of date.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { PLUGIN, eslintPlan } from './eslint.js';

export const PACKAGES = {
  core: '@koiwu/react-hooklink',
  ui: '@koiwu/react-hooklink-ui',
  data: '@koiwu/react-hooklink-data',
  ai: '@koiwu/react-hooklink-ai',
};

export const START = '<!-- hooklink:start -->';
export const END = '<!-- hooklink:end -->';

/** The pointer line: the one change with a measured saving in the evals, so it is written as is. */
export const POINTER =
  'This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui`, `@koiwu/react-hooklink-data` or `@koiwu/react-hooklink-ai`, read the `AGENTS.md` in that package (`node_modules/@koiwu/<package>/AGENTS.md`).';

export const HOSTED_URL = 'https://hooklink.org/mcp';

const block = () => `${START}\n${POINTER}\n${END}`;

/** Puts Hooklink's block in a Markdown file: replaces the marked block if there is one, or adds it at the end. */
export function withBlock(text) {
  if (text === null) return `${block()}\n`;
  const start = text.indexOf(START);
  const end = text.indexOf(END, start);
  if (start >= 0 && end > start) return text.slice(0, start) + block() + text.slice(end + END.length);
  const sep = text.length === 0 ? '' : text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n';
  return `${text}${sep}${block()}\n`;
}

/**
 * The hosted server's address for a project, naming the version of each Hooklink package it has, such as
 * `https://hooklink.org/mcp?core=1.5.0&ui=0.3.0`, so the server answers from those versions' docs. `versions` maps a
 * short name (core, ui, data, ai) to a version; one that isn't a plain version is left out.
 */
export function hostedUrl(versions = {}) {
  const query = Object.entries(versions)
    .filter(([short, version]) => short in PACKAGES && /^\d+\.\d+\.\d+$/.test(version))
    .map(([short, version]) => `${short}=${version}`)
    .join('&');
  return query ? `${HOSTED_URL}?${query}` : HOSTED_URL;
}

/** The version of each Hooklink package the project has: installed, or else the one its package.json asks for. */
export function projectVersions(root, pkg, wanted) {
  const ranges = { ...pkg.dependencies, ...pkg.devDependencies };
  const out = {};
  for (const [short, name] of Object.entries(PACKAGES)) {
    if (!wanted.includes(name)) continue;
    let version;
    try {
      version = JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')).version;
    } catch {
      version = /^[\^~=]?(\d+\.\d+\.\d+)$/.exec(String(ranges[name] ?? '').trim())?.[1];
    }
    if (typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version)) out[short] = version;
  }
  return out;
}

/** The MCP server entry for a client: the local server from the AI package, or the hosted one at `url`. */
export function serverEntry(client, mcp, url = HOSTED_URL) {
  if (mcp === 'local') {
    const local = { command: 'npx', args: ['-p', PACKAGES.ai, 'hooklink-mcp'] };
    return client === 'claude' ? { type: 'stdio', ...local } : local;
  }
  return client === 'claude' ? { type: 'http', url } : { url };
}

/** Adds or updates `mcpServers.hooklink` in a JSON config, keeping every other key. */
export function withServer(text, entry) {
  let config = {};
  if (text !== null && text.trim()) {
    config = JSON.parse(text);
    if (typeof config !== 'object' || config === null || Array.isArray(config)) throw new Error('it is not a JSON object');
  }
  const servers = config.mcpServers && typeof config.mcpServers === 'object' ? config.mcpServers : {};
  const next = { ...config, mcpServers: { ...servers, hooklink: entry } };
  const indent = text && /^\{\n(\t| +)/.exec(text)?.[1];
  return `${JSON.stringify(next, null, indent ?? 2)}\n`;
}

export const TOML_START = '# hooklink:start';
export const TOML_END = '# hooklink:end';

/** The Hooklink server in Codex's config.toml format, between Hooklink's markers. */
export function codexBlock(mcp, url = HOSTED_URL) {
  const body =
    mcp === 'local'
      ? `command = "npx"\nargs = ["-p", "${PACKAGES.ai}", "hooklink-mcp"]`
      : `url = "${url}"`;
  return `${TOML_START}\n[mcp_servers.hooklink]\n${body}\n${TOML_END}`;
}

/**
 * Adds or updates the Hooklink server in a Codex `config.toml`. Only the marked block is Hooklink's: a hooklink
 * server written anywhere else in the file is the project's own, so the file is left alone (this throws).
 */
export function withCodexServer(text, mcp, url = HOSTED_URL) {
  const blockText = codexBlock(mcp, url);
  if (text === null || !text.trim()) return `${blockText}\n`;
  const start = text.indexOf(TOML_START);
  const end = text.indexOf(TOML_END, start);
  const outside = start >= 0 && end > start ? text.slice(0, start) + text.slice(end + TOML_END.length) : text;
  // [mcp_servers.hooklink], [mcp_servers.hooklink.env], `mcp_servers.hooklink.url = ...` or `hooklink = { ... }`
  // under [mcp_servers]: a server Hooklink did not write.
  const lines = outside.split('\n');
  let table = '';
  for (const line of lines) {
    const header = /^\s*\[\s*([^\]]+?)\s*\]/.exec(line);
    if (header) table = header[1].replace(/\s+/g, '');
    const key = /^\s*([A-Za-z0-9_."-]+)\s*=/.exec(line)?.[1].replace(/"/g, '');
    const full = key ? (table ? `${table}.${key}` : key) : table;
    if (/^mcp_servers\.hooklink(\.|$)/.test(full)) throw new Error('it already names a hooklink server outside Hooklink\'s markers');
  }
  if (start >= 0 && end > start) return text.slice(0, start) + blockText + text.slice(end + TOML_END.length);
  return `${text.replace(/\n*$/, '')}\n\n${blockText}\n`;
}

/** Cursor's rule file. It is Hooklink's own file, so it is only replaced when it carries Hooklink's mark. */
export function cursorRule() {
  return ['---', 'description: Hooklink packages in this project', 'alwaysApply: true', '---', '', block(), ''].join('\n');
}

export function packageManager(root) {
  if (existsSync(join(root, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(join(root, 'yarn.lock'))) return 'yarn';
  if (existsSync(join(root, 'bun.lockb')) || existsSync(join(root, 'bun.lock'))) return 'bun';
  return 'npm';
}

export function installCommand(manager, names, { dev = false } = {}) {
  const verb = manager === 'npm' ? 'install' : 'add';
  const flag = !dev ? [] : manager === 'npm' ? ['--save-dev'] : manager === 'bun' ? ['-d'] : ['-D'];
  return [manager, verb, ...flag, ...names];
}

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null);

/**
 * Every change init would make, without making any. `packages` names which Hooklink packages the project should
 * have (core, ui, data, ai); by default the ones it already has, or core alone.
 */
export function plan(root, options = {}) {
  root = resolve(root);
  const pkgPath = join(root, 'package.json');
  if (!existsSync(pkgPath)) throw new Error(`There is no package.json in ${root}. Run hooklink init in the project's folder.`);
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const has = new Set(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }));
  const wanted = options.packages?.length
    ? options.packages.map((p) => PACKAGES[p] ?? p)
    : Object.values(PACKAGES).filter((name) => has.has(name));
  if (!wanted.length) wanted.push(PACKAGES.core);
  const missing = wanted.filter((name) => !has.has(name));
  const mcp = options.mcp ?? (wanted.includes(PACKAGES.ai) ? 'local' : 'hosted');
  if (!['local', 'hosted', 'none'].includes(mcp)) throw new Error(`--mcp takes local, hosted or none, not "${mcp}".`);
  if (mcp === 'local' && !wanted.includes(PACKAGES.ai)) throw new Error('The local MCP server comes with @koiwu/react-hooklink-ai. Add --packages ai, or use --mcp hosted.');

  // The hosted server answers from the docs of the versions the project has; run init again after an upgrade.
  const url = hostedUrl(projectVersions(root, pkg, wanted));
  const files = [];
  const add = (file, before, after, note) => files.push({ file, action: before === null ? 'create' : before === after ? 'unchanged' : 'update', before, after, note });

  for (const file of ['AGENTS.md', 'CLAUDE.md']) {
    const before = read(join(root, file));
    add(file, before, withBlock(before), 'the pointer line, between hooklink markers');
  }
  if (options.cursor !== false) {
    const file = join('.cursor', 'rules', 'hooklink.mdc');
    const before = read(join(root, file));
    if (before !== null && !before.includes(START)) files.push({ file, action: 'skip', before, after: before, note: 'a hooklink.mdc that Hooklink did not write is left alone' });
    else add(file, before, before === null ? cursorRule() : withBlock(before), 'a rule that is always on, with the pointer line');
  }
  if (mcp !== 'none') {
    const targets = [['.mcp.json', 'claude']];
    if (options.cursor !== false) targets.push([join('.cursor', 'mcp.json'), 'cursor']);
    for (const [file, client] of targets) {
      const before = read(join(root, file));
      try {
        add(file, before, withServer(before, serverEntry(client, mcp, url)), `the ${mcp} Hooklink MCP server for ${client === 'claude' ? 'Claude Code' : 'Cursor'}`);
      } catch (error) {
        files.push({ file, action: 'skip', before, after: before, note: `it can't be read as JSON (${error.message}), so it is left alone` });
      }
    }
  }
  // Codex reads a project's .codex/config.toml once the project is trusted. Added when the project already has a
  // .codex folder, or when asked for.
  if (mcp !== 'none' && (options.codex === true || (options.codex !== false && existsSync(join(root, '.codex'))))) {
    const file = join('.codex', 'config.toml');
    const before = read(join(root, file));
    try {
      add(file, before, withCodexServer(before, mcp, url), `the ${mcp} Hooklink MCP server for Codex, between hooklink markers (Codex reads it once you trust the project)`);
    } catch (error) {
      files.push({ file, action: 'skip', before, after: before, note: `${error.message}, so it is left alone` });
    }
  }
  // The Hooklink lint rules, so an agent that runs ESLint is told about a Hooklink mistake as it writes it.
  let lint = { kind: 'off' };
  if (options.eslint !== false) {
    lint = eslintPlan(root, pkg);
    if (lint.kind === 'edit') add(lint.file, lint.before, lint.after, 'the Hooklink lint rules (hooklink.configs.recommended) at the end');
    else if (lint.kind === 'manual') files.push({ file: lint.file, action: 'manual', before: lint.before ?? null, after: lint.before ?? null, note: `not edited, since ${lint.reason}. Add these lines yourself:`, how: lint.how });
    else if (lint.kind === 'none') files.push({ file: 'eslint.config.js', action: 'skip', before: null, after: null, note: 'there is no ESLint in this project, so the Hooklink lint rules are left off; install ESLint to use them' });
  }
  const manager = packageManager(root);
  const install = [];
  if (options.install !== false) {
    if (missing.length) install.push(installCommand(manager, missing));
    if ((lint.kind === 'edit' || lint.kind === 'manual') && !has.has(PLUGIN)) install.push(installCommand(manager, [PLUGIN], { dev: true }));
  }
  return { root, manager, mcp, packages: wanted, install, files };
}

/** Writes what the plan shows and runs its install command. `run` is replaceable for tests. */
export function apply(planned, { run = (cmd, cwd) => spawnSync(cmd[0], cmd.slice(1), { cwd, stdio: 'inherit', shell: process.platform === 'win32' }) } = {}) {
  for (const f of planned.files) {
    if (f.action !== 'create' && f.action !== 'update') continue;
    const path = join(planned.root, f.file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, f.after);
  }
  for (const cmd of planned.install) {
    const result = run(cmd, planned.root);
    if (result?.status !== 0) return { ok: false, message: `${cmd.join(' ')} stopped with code ${result?.status}. The files were written; install the packages yourself.` };
  }
  return { ok: true };
}

const SYMBOL = { create: '+ create', update: '~ update', unchanged: '  as is ', skip: '! skip  ', manual: '! by hand' };

export function formatPlan(planned) {
  const lines = ['hooklink init will:', ''];
  for (const cmd of planned.install) lines.push(`  run      ${cmd.join(' ')}`);
  if (!planned.install.length) lines.push(`  install  nothing: ${planned.packages.join(', ')} already in package.json`);
  for (const f of planned.files) {
    lines.push(`  ${SYMBOL[f.action]} ${f.file}: ${f.note}`);
    if (f.how) lines.push('', ...f.how.split('\n').map((l) => (l ? `           ${l}` : '')), '');
  }
  const changes = planned.files.filter((f) => f.action === 'create' || f.action === 'update').length + planned.install.length;
  lines.push('', changes ? `${changes} change${changes === 1 ? '' : 's'}.` : 'Nothing to change: the project is already set up.');
  return lines.join('\n');
}
