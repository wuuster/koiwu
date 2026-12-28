// Checks the plugin's files without Claude Code: the manifest, the MCP config, each skill's frontmatter, and that the
// pointer line in the first skill is the same as the one hooklink init writes.
// It is here and not in the plugin's folder because Anthropic's directory takes no scripts from an organization that isn't
// Verified.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HOSTED_URL, POINTER } from '../hooklink-init/src/init.js';

const plugin = new URL('../hooklink-claude-plugin/', import.meta.url);
const here = (path) => new URL(path, plugin);
const json = (path) => JSON.parse(readFileSync(here(path), 'utf8'));

test('the repository is a marketplace that lists this plugin', () => {
  const market = json('../.claude-plugin/marketplace.json');
  assert.equal(market.name, 'hooklink');
  // Its first name, for whoever has it installed.
  assert.deepEqual(market.renames, { hooklink: 'react-hooklink' });
  assert.deepEqual(market.plugins.map((p) => [p.name, p.source]), [[json('./.claude-plugin/plugin.json').name, './hooklink-claude-plugin']]);
});

test('the manifest names the plugin', () => {
  const manifest = json('./.claude-plugin/plugin.json');
  // Another company's connector in Anthropic's directory is called "hooklink", so the plugin can't be.
  assert.equal(manifest.name, 'react-hooklink');
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.ok(manifest.description && manifest.author?.name);
  assert.match(manifest.privacyPolicyUrl, /^https:\/\//);
  // Only the manifest and the listing's icon go in .claude-plugin/.
  assert.deepEqual(readdirSync(here('./.claude-plugin/')).sort(), ['icon.png', 'plugin.json']);
  // Anthropic's directory takes a square PNG of 512 to 2048 pixels a side. A PNG's width and height are bytes 16 to 23.
  // The path is from the plugin's own folder.
  assert.equal(manifest.icon, './.claude-plugin/icon.png');
  const icon = readFileSync(here(manifest.icon));
  const [width, height] = [icon.readUInt32BE(16), icon.readUInt32BE(20)];
  assert.ok(width === height && width >= 512 && width <= 2048);
});

test('the plugin holds only files the directory takes', () => {
  const files = readdirSync(plugin, { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => one.name);
  assert.deepEqual(files.filter((name) => !/\.(?:md|json)$/.test(name)), ['icon.png']);
});

test('the MCP config adds the hosted server', () => {
  assert.deepEqual(json('./.mcp.json'), { mcpServers: { hooklink: { type: 'http', url: HOSTED_URL } } });
});

test('the listing says what goes to hooklink.org, and the skill asks before it sends code', () => {
  const { description } = json('./.claude-plugin/plugin.json');
  assert.match(description, /hooklink\.org, which gets the search words and page names/);
  assert.match(description, /your code only if you say yes/);
  assert.equal(json('../.claude-plugin/marketplace.json').plugins[0].description, description);
  const skill = readFileSync(here('./skills/use-hooklink/SKILL.md'), 'utf8');
  assert.match(skill, /May I send this code to hooklink\.org to check it\?", and wait for a yes/);
});

test('each skill has a name that matches its folder and a description', () => {
  const skills = readdirSync(here('./skills/'));
  assert.deepEqual(skills.sort(), ['check-hooklink', 'use-hooklink']);
  for (const skill of skills) {
    const text = readFileSync(here(`./skills/${skill}/SKILL.md`), 'utf8');
    const front = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1];
    assert.ok(front, `${skill} has frontmatter`);
    assert.match(front, new RegExp(`^name: ${skill}$`, 'm'));
    const description = /^description: (.+)$/m.exec(front)?.[1] ?? '';
    assert.ok(description.length > 40 && description.length <= 1024, `${skill} has a description`);
    assert.doesNotMatch(text, /HookLink/, 'spelled Hooklink');
  }
});

test('the first skill opens with the pointer line', () => {
  const text = readFileSync(here('./skills/use-hooklink/SKILL.md'), 'utf8');
  const body = text.replace(/^---\n[\s\S]*?\n---\n\n/, '');
  assert.ok(body.startsWith(`${POINTER}\n`), 'the pointer line, word for word');
});
