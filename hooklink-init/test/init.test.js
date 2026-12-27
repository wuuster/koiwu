import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { END, HOSTED_URL, POINTER, START, apply, formatPlan, hostedUrl, plan, projectVersions, withBlock, withCodexServer, withServer } from '../src/init.js';
import { parseArgs } from '../src/cli.js';

const cli = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const project = (files = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'hooklink-init-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', private: true, dependencies: { react: '^19.0.0' } }));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(join(dir, file, '..'), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  return dir;
};
const noInstall = { run: () => ({ status: 0 }) };
const text = (dir, file) => readFileSync(join(dir, file), 'utf8');

describe('the Markdown block', () => {
  it('is added at the end, keeping what is there', () => {
    assert.equal(withBlock('# My app\n\nOur rules.\n'), `# My app\n\nOur rules.\n\n${START}\n${POINTER}\n${END}\n`);
    assert.equal(withBlock(null), `${START}\n${POINTER}\n${END}\n`);
  });

  it('is replaced in place on a second run, and the rest stays', () => {
    const old = `# App\n\n${START}\nan old pointer\n${END}\n\nMore rules.\n`;
    assert.equal(withBlock(old), `# App\n\n${START}\n${POINTER}\n${END}\n\nMore rules.\n`);
    assert.equal(withBlock(withBlock(old)), withBlock(old));
  });
});

describe('the MCP config', () => {
  it('adds one server and keeps the others', () => {
    const before = JSON.stringify({ mcpServers: { github: { command: 'gh-mcp' } }, other: 1 }, null, 4);
    const after = JSON.parse(withServer(before, { type: 'http', url: HOSTED_URL }));
    assert.deepEqual(after, { mcpServers: { github: { command: 'gh-mcp' }, hooklink: { type: 'http', url: HOSTED_URL } }, other: 1 });
    assert.match(withServer(before, {}), /^\{\n {4}"/);
  });

  it('refuses a file that is not a JSON object', () => {
    assert.throws(() => withServer('[]', {}), /not a JSON object/);
    assert.throws(() => withServer('{ nope', {}));
  });
});

describe("the hosted server's address", () => {
  it('names the version of each package, installed first, else the one package.json asks for', () => {
    assert.equal(hostedUrl({}), HOSTED_URL);
    assert.equal(hostedUrl({ core: '1.5.0', ui: '0.3.0', other: '1.0.0', data: 'latest' }), `${HOSTED_URL}?core=1.5.0&ui=0.3.0`);
    const dir = project({ 'node_modules/@koiwu/react-hooklink/package.json': '{"version":"1.5.2"}' });
    const pkg = { dependencies: { '@koiwu/react-hooklink': '^1.5.0', '@koiwu/react-hooklink-ui': '~0.3.1', '@koiwu/react-hooklink-data': 'workspace:*' } };
    const all = ['@koiwu/react-hooklink', '@koiwu/react-hooklink-ui', '@koiwu/react-hooklink-data'];
    assert.deepEqual(projectVersions(dir, pkg, all), { core: '1.5.2', ui: '0.3.1' });
  });

  it('is what init writes for the hosted server, in every client', () => {
    const dir = project({ 'node_modules/@koiwu/react-hooklink/package.json': '{"version":"1.5.0"}' });
    apply(plan(dir, { install: false, codex: true }), noInstall);
    const url = `${HOSTED_URL}?core=1.5.0`;
    assert.equal(JSON.parse(text(dir, '.mcp.json')).mcpServers.hooklink.url, url);
    assert.equal(JSON.parse(text(dir, '.cursor/mcp.json')).mcpServers.hooklink.url, url);
    assert.match(text(dir, '.codex/config.toml'), new RegExp(`url = "${url.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}"`));
  });
});

describe("Codex's config.toml", () => {
  it('adds the server between markers at the end, and replaces only that block later', () => {
    const before = 'model = "o3"\n\n[mcp_servers.other]\ncommand = "other"\n';
    const once = withCodexServer(before, 'hosted');
    assert.equal(once, `${before}\n# hooklink:start\n[mcp_servers.hooklink]\nurl = "${HOSTED_URL}"\n# hooklink:end\n`);
    assert.equal(withCodexServer(once, 'hosted'), once);
    const local = withCodexServer(once, 'local');
    assert.ok(local.startsWith(before));
    assert.match(local, /\[mcp_servers\.hooklink\]\ncommand = "npx"\nargs = \["-p", "@koiwu\/react-hooklink-ai", "hooklink-mcp"\]\n# hooklink:end\n$/);
  });

  it('leaves a hooklink server the project wrote itself', () => {
    for (const own of ['[mcp_servers.hooklink]\nurl = "x"\n', '[mcp_servers]\nhooklink = { url = "x" }\n', 'mcp_servers.hooklink.url = "x"\n', '[ mcp_servers.hooklink.env ]\nA = "b"\n']) {
      assert.throws(() => withCodexServer(own, 'hosted'), /outside Hooklink's markers/, own);
    }
    assert.doesNotThrow(() => withCodexServer('[mcp_servers.hooklinks]\nurl = "x"\n', 'hosted'));
  });

  it('is written when the project has a .codex folder or --codex is given, and not otherwise', () => {
    const file = (p) => p.files.find((f) => f.file === join('.codex', 'config.toml'));
    assert.equal(file(plan(project(), { install: false })), undefined);
    assert.equal(file(plan(project(), { install: false, codex: true })).action, 'create');
    const dir = project({ '.codex/config.toml': 'model = "o3"\n' });
    const p = plan(dir, { install: false });
    assert.equal(file(p).action, 'update');
    assert.equal(file(plan(dir, { install: false, codex: false })), undefined);
    assert.equal(file(plan(dir, { install: false, mcp: 'none' })), undefined);
    apply(p, noInstall);
    assert.match(text(dir, '.codex/config.toml'), /^model = "o3"\n\n# hooklink:start\n\[mcp_servers\.hooklink\]\nurl = /);
    assert.equal(file(plan(dir, { install: false })).action, 'unchanged');
    const own = project({ '.codex/config.toml': '[mcp_servers.hooklink]\nurl = "mine"\n' });
    assert.equal(file(plan(own, { install: false })).action, 'skip');
  });
});

describe('hooklink init', () => {
  it('plans every change before making any', () => {
    const dir = project({ 'AGENTS.md': '# Agents\n' });
    const p = plan(dir);
    assert.deepEqual(p.install, [['npm', 'install', '@koiwu/react-hooklink']]);
    assert.equal(p.mcp, 'hosted');
    assert.deepEqual(p.files.map((f) => [f.file, f.action]), [
      ['AGENTS.md', 'update'],
      ['CLAUDE.md', 'create'],
      [join('.cursor', 'rules', 'hooklink.mdc'), 'create'],
      ['.mcp.json', 'create'],
      [join('.cursor', 'mcp.json'), 'create'],
      ['eslint.config.js', 'skip'],
    ]);
    assert.equal(text(dir, 'AGENTS.md'), '# Agents\n');
    assert.match(formatPlan(p), /run {6}npm install @koiwu\/react-hooklink/);
  });

  it('lists what --no-install leaves you to run, the lint plugin included', () => {
    const dir = project({ 'eslint.config.js': 'export default [];\n' });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', devDependencies: { eslint: '^10.0.0' } }));
    const shown = formatPlan(plan(dir, { install: false }));
    assert.match(shown, /yourself npm install @koiwu\/react-hooklink {2}\(left out by --no-install\)/);
    assert.match(shown, /yourself npm install --save-dev @koiwu\/eslint-plugin-hooklink/);
    assert.doesNotMatch(shown, /already in package\.json/);
  });

  it('writes the plan, and a second run changes nothing', () => {
    const dir = project({ 'CLAUDE.md': 'Use tabs.\n', '.mcp.json': '{ "mcpServers": { "db": { "command": "db-mcp" } } }\n' });
    const installs = [];
    assert.deepEqual(apply(plan(dir), { run: (cmd) => (installs.push(cmd), { status: 0 }) }), { ok: true });
    assert.deepEqual(installs, [['npm', 'install', '@koiwu/react-hooklink']]);
    assert.equal(text(dir, 'CLAUDE.md'), `Use tabs.\n\n${START}\n${POINTER}\n${END}\n`);
    assert.deepEqual(JSON.parse(text(dir, '.mcp.json')).mcpServers, { db: { command: 'db-mcp' }, hooklink: { type: 'http', url: HOSTED_URL } });
    assert.deepEqual(JSON.parse(text(dir, '.cursor/mcp.json')).mcpServers, { hooklink: { url: HOSTED_URL } });
    assert.match(text(dir, '.cursor/rules/hooklink.mdc'), /^---\ndescription: Hooklink packages in this project\nalwaysApply: true\n---\n/);

    // As if the packages were now installed: the hosted server's address now names the version, so the server
    // answers from its docs, and after that a run changes nothing.
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', dependencies: { '@koiwu/react-hooklink': '^1.5.0' } }));
    const again = plan(dir);
    assert.deepEqual(again.install, []);
    assert.deepEqual(again.files.filter((f) => f.action === 'update').map((f) => f.file).sort(), ['.cursor/mcp.json', '.mcp.json'].map((f) => join(f)).sort());
    apply(again, noInstall);
    assert.deepEqual(JSON.parse(text(dir, '.mcp.json')).mcpServers.hooklink, { type: 'http', url: `${HOSTED_URL}?core=1.5.0` });
    const third = plan(dir);
    assert.ok(third.files.every((f) => f.action === 'unchanged' || f.action === 'skip'), JSON.stringify(third.files.map((f) => f.action)));
    assert.match(formatPlan(third), /Nothing to change/);
  });

  it('uses the AI package\'s local MCP server when the project has that package', () => {
    const dir = project();
    const p = plan(dir, { packages: ['core', 'ai'] });
    assert.equal(p.mcp, 'local');
    apply(p, noInstall);
    assert.deepEqual(JSON.parse(text(dir, '.mcp.json')).mcpServers.hooklink, { type: 'stdio', command: 'npx', args: ['-p', '@koiwu/react-hooklink-ai', 'hooklink-mcp'] });
    assert.throws(() => plan(project(), { mcp: 'local' }), /comes with @koiwu\/react-hooklink-ai/);
  });

  it('prints nothing but JSON with --dry-run --json, also when there are changes to make', () => {
    const dir = project();
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, dir, '--dry-run', '--json'], { encoding: 'utf8' });
    assert.deepEqual([status, stderr], [0, '']);
    assert.ok(JSON.parse(stdout).files.some((f) => f.action === 'create'));
    assert.deepEqual(readdirSync(dir), ['package.json']);
  });

  it('leaves alone what it should not touch', () => {
    const dir = project({ '.cursor/rules/hooklink.mdc': 'my own rule\n', '.mcp.json': '{ broken' });
    const p = plan(dir, { install: false });
    assert.deepEqual(p.install, []);
    assert.equal(p.files.find((f) => f.file.endsWith('hooklink.mdc')).action, 'skip');
    assert.equal(p.files.find((f) => f.file === '.mcp.json').action, 'skip');
    apply(p, noInstall);
    assert.equal(text(dir, '.cursor/rules/hooklink.mdc'), 'my own rule\n');
    assert.equal(text(dir, '.mcp.json'), '{ broken');
  });

  it('picks the package manager from the lockfile, and adds only what is missing', () => {
    const dir = project({ 'pnpm-lock.yaml': '' });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', dependencies: { '@koiwu/react-hooklink': '1.5.0' } }));
    assert.deepEqual(plan(dir, { packages: ['core', 'ui'] }).install, [['pnpm', 'add', '@koiwu/react-hooklink-ui']]);
    assert.equal(plan(dir, { mcp: 'none', cursor: false, eslint: false }).files.length, 2);
  });
});

describe('the command', () => {
  it('reads its options', () => {
    assert.deepEqual(parseArgs(['app', '--packages', 'core,ai', '--mcp', 'local', '--no-cursor', '--no-eslint', '--dry-run']), { root: 'app', options: { packages: ['core', 'ai'], mcp: 'local', cursor: false, eslint: false, dryRun: true } });
    assert.deepEqual(parseArgs(['--codex']).options, { codex: true });
    assert.deepEqual(parseArgs(['--no-codex']).options, { codex: false });
    assert.throws(() => parseArgs(['--packages', 'core,charts']), /There is no package "charts"/);
  });

  it('changes nothing without --yes when no one can answer, and writes with --yes', () => {
    const dir = project();
    const shown = spawnSync(process.execPath, [cli, dir, '--no-install'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert.equal(shown.status, 0);
    assert.match(shown.stdout, /Nothing was changed\. Run again with --yes/);
    assert.equal(spawnSync(process.execPath, [cli, dir, '--no-install', '--yes']).status, 0);
    assert.match(text(dir, 'AGENTS.md'), /This app uses Hooklink/);
    assert.equal(spawnSync(process.execPath, [cli, join(dir, 'nowhere')]).status, 2);
  });
});

describe('the install links', () => {
  it('are the ones the AI package README shows, and carry the hosted server', async () => {
    const { cursorLink, hostedLinks, vscodeLink } = await import('../src/links.js');
    const readme = readFileSync(new URL('../../react-hooklink-ai/README.md', import.meta.url), 'utf8');
    const links = hostedLinks();
    assert.ok(readme.includes(`](${links.cursor})`), 'the Cursor link in the README');
    assert.ok(readme.includes(`](${links.vscode})`), 'the VS Code link in the README');
    // Cursor: the server without its name, as base64.
    const config = new URL(cursorLink('hooklink', { url: HOSTED_URL })).searchParams.get('config');
    assert.deepEqual(JSON.parse(Buffer.from(config, 'base64').toString()), { url: HOSTED_URL });
    // VS Code: a vscode: link inside the redirect, whose query is the server with its name.
    const inner = new URL(vscodeLink('hooklink', { type: 'http', url: HOSTED_URL })).searchParams.get('url');
    assert.ok(inner.startsWith('vscode:mcp/install?'));
    assert.deepEqual(JSON.parse(decodeURIComponent(inner.slice('vscode:mcp/install?'.length))), { name: 'hooklink', type: 'http', url: HOSTED_URL });
  });
});

describe('files that are easy to damage', () => {
  const lone = `# Rules\n${START}\nold, its end line deleted by hand\n\n## Ours\nNever push to main.\n`;

  it('leaves a file whose markers are not one matched pair', () => {
    for (const before of [lone, `${END}\n${START}\n`, `${withBlock(null)}${withBlock(null)}`]) {
      const dir = project({ 'AGENTS.md': before });
      apply(plan(dir), noInstall);
      apply(plan(dir), noInstall);
      assert.equal(text(dir, 'AGENTS.md'), before);
      assert.equal(plan(dir).files.find((f) => f.file === 'AGENTS.md').action, 'skip');
    }
  });

  it('does not take a marker named in a sentence for one', () => {
    const before = `Put it between \`${START}\` and \`${END}\`.\n\nKeep me.\n`;
    assert.ok(withBlock(withBlock(before)).startsWith(before));
    assert.equal(withBlock(withBlock(before)), withBlock(before));
  });

  it('keeps Windows line endings and a byte order mark, and changes nothing on a second run', () => {
    const json = '\uFEFF{\r\n  "mcpServers": {\r\n    "other": { "command": "x" }\r\n  }\r\n}\r\n';
    const dir = project({ 'AGENTS.md': '# Ours\r\n\r\nRule.\r\n', 'CLAUDE.md': `\uFEFF${START}\r\nold\r\n${END}\r\n`, '.mcp.json': json, '.codex/config.toml': '[profile]\r\nmodel = "x"\r\n' });
    apply(plan(dir), noInstall);
    for (const file of ['AGENTS.md', 'CLAUDE.md', '.mcp.json', '.codex/config.toml']) {
      assert.doesNotMatch(text(dir, file), /(?<!\r)\n/, `${file} has a bare line feed`);
    }
    assert.ok(text(dir, '.mcp.json').startsWith('\uFEFF'));
    assert.ok(text(dir, 'CLAUDE.md').startsWith(`\uFEFF${START}`));
    assert.deepEqual(plan(dir).files.filter((f) => f.action === 'create' || f.action === 'update'), []);
  });

  it('follows a link inside the project and leaves one that goes outside it', () => {
    const outside = mkdtempSync(join(tmpdir(), 'hooklink-outside-'));
    writeFileSync(join(outside, 'shared.md'), 'shared\n');
    const dir = project({ 'AGENTS.md': '# Ours\n' });
    symlinkSync('AGENTS.md', join(dir, 'CLAUDE.md'));
    symlinkSync(outside, join(dir, '.cursor'));
    mkdirSync(join(dir, '.codex'));
    symlinkSync(join(outside, 'not-there.toml'), join(dir, '.codex', 'config.toml'));
    apply(plan(dir), noInstall);
    assert.equal(text(dir, 'CLAUDE.md').split(START).length, 2);
    assert.deepEqual(readdirSync(outside), ['shared.md']);
  });
});

describe('what init writes on a first run, and what it leaves', () => {
  it('names the versions it has just installed, so a second run changes nothing', () => {
    const dir = project({ 'package.json': '{}' });
    const install = (cmd) => {
      writeFileSync(join(dir, 'package.json'), '{"dependencies":{"@koiwu/react-hooklink":"^1.5.0"}}');
      mkdirSync(join(dir, 'node_modules', '@koiwu', 'react-hooklink'), { recursive: true });
      writeFileSync(join(dir, 'node_modules', '@koiwu', 'react-hooklink', 'package.json'), '{"version":"1.5.0"}');
      return { status: 0 };
    };
    assert.deepEqual(apply(plan(dir), { run: install }), { ok: true });
    for (const file of ['.mcp.json', '.cursor/mcp.json']) assert.match(text(dir, file), /mcp\?core=1\.5\.0/);
    assert.ok(plan(dir).files.every((f) => f.action !== 'create' && f.action !== 'update'));
  });

  it('still writes its files when the install fails', () => {
    const dir = project({ 'package.json': '{}' });
    assert.equal(apply(plan(dir), { run: () => ({ status: 1 }) }).ok, false);
    assert.match(text(dir, 'AGENTS.md'), /hooklink:start/);
  });

  it('leaves an mcpServers that is not an object as it found it', () => {
    for (const value of ['["abc"]', '"abc"', 'null', '3']) {
      const before = `{"mcpServers":${value},"keep":true}`;
      assert.throws(() => withServer(before, { url: 'x' }), /not an object/);
      const dir = project({ 'package.json': '{}', '.mcp.json': before });
      apply(plan(dir, { install: false }), noInstall);
      assert.equal(text(dir, '.mcp.json'), before);
    }
  });
});
