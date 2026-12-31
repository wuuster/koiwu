// The default-reach measure: how often an agent uses Hooklink when it is installed but nobody mentions it. Each task
// asks for an ordinary piece of an app, in words that name no package, hook or component; the run records what the
// agent's code imports from Hooklink, not whether the code is right. Nothing is graded and there is no bar.
//
//   node evals/reach.mjs --dry-run --repeats 5                       how many runs, and roughly what they cost
//   node evals/reach.mjs --agent claude --arm installed --model <id> --repeats 5 --max-runs 35
//   node evals/reach.mjs --agent fake-hooklink --arm installed        checks the harness, with no model and no cost
//   node evals/reach-report.mjs evals/results/reach-*
//
// Arms, all on the packages built from this checkout (node evals/prepare.mjs --arm bundled):
//   installed  Hooklink is in package.json and node_modules, and the app's AGENTS.md doesn't mention it
//   pointer    the same, plus the pointer line that hooklink init writes
//   plugin     installed, with the Claude Code plugin's skills and the local MCP server (runs have no network)
//   mcp        installed, with the local MCP server
//
// Options: --tasks all|<id,id> (all), --repeats N (5), --concurrency N (2), --model <name>, --timeout <minutes> (15),
// --out <folder> (evals/results/reach-<agent>-<arm>-<time>), --keep, --cost-per-run <dollars> (0.35, for --dry-run),
// --max-runs N (needed by claude and codex, which cost money: a plan bigger than N is refused).
import { randomBytes } from 'node:crypto';
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agents, invalidReason, readDocs } from './lib/agents.mjs';
import { EVALS, POINTER, REPO, WORK, namesIn, parseArgs, sh } from './lib/common.mjs';
import { collectImports, typeCheck } from './lib/grade.mjs';

export const REACH_ARMS = ['installed', 'pointer', 'plugin', 'mcp'];
const TASKS = join(EVALS, 'reach', 'tasks');

/** Every reach task, in id order. A prompt that names an API is refused: it would decide the answer. */
export function loadReachTasks(which = 'all') {
  const tasks = readdirSync(TASKS)
    .sort()
    .map((id) => {
      const task = JSON.parse(readFileSync(join(TASKS, id, 'reach.json'), 'utf8'));
      if (task.id !== id) throw new Error(`reach/tasks/${id}/reach.json has id "${task.id}"`);
      const prompt = readFileSync(join(TASKS, id, 'prompt.md'), 'utf8').trim();
      const names = namesIn(prompt);
      if (names.length) throw new Error(`reach/tasks/${id}/prompt.md names ${names.join(', ')}`);
      return { ...task, dir: join(TASKS, id), prompt };
    });
  if (which === 'all') return tasks;
  const ids = which.split(',');
  const missing = ids.filter((id) => !tasks.some((t) => t.id === id));
  if (missing.length) throw new Error(`No such reach task: ${missing.join(', ')}`);
  return tasks.filter((t) => ids.includes(t.id));
}

/** What a finished app's own code takes from Hooklink: packages, exports, and whether any of them fits the task. */
export function reachOf(appDir, task) {
  const { names, bare } = collectImports(appDir);
  // A stylesheet alone uses nothing of Hooklink's, so it doesn't count.
  const sources = [...names.keys(), ...bare].filter((source) => !source.endsWith('.css'));
  const packages = new Set(sources.map((source) => /^@koiwu\/[^/]+/.exec(source)?.[0]).filter(Boolean));
  const exports = [...new Set([...names.values()].flatMap((set) => [...set]))].sort();
  const fitting = exports.filter((name) => task.fits.includes(name));
  return { used: packages.size > 0, packages: [...packages].sort(), exports, fitting, fits: fitting.length > 0 };
}

/** Not agents: they write a task's `hooklink/` or `plain/` answer, to check the harness end to end at no cost. */
const fake = (folder) => ({
  version: () => `fake: copies each task's ${folder}/ answer`,
  free: true,
  async run({ appDir, task }) {
    const started = Date.now();
    if (existsSync(join(task.dir, folder))) cpSync(join(task.dir, folder), appDir, { recursive: true });
    return { exitCode: 0, timedOut: false, ms: Date.now() - started, tokens: null, costUsd: 0, turns: 0, opened: [], seen: [], read: [], toolCalls: 0, toolErrors: 0, sandboxBlocked: false, log: '' };
  },
});
const AGENTS = { claude: agents.claude, codex: agents.codex, 'fake-hooklink': fake('hooklink'), 'fake-plain': fake('plain') };

async function main() {
  const args = parseArgs(process.argv.slice(2), { tasks: 'all', repeats: '5', concurrency: '2', timeout: '15', 'cost-per-run': '0.35' });
  const tasks = loadReachTasks(String(args.tasks));
  const repeats = Number(args.repeats);
  if (args['dry-run']) {
    const arms = args.arm ? [String(args.arm)] : REACH_ARMS;
    const runs = tasks.length * arms.length * repeats;
    const each = Number(args['cost-per-run']);
    console.log(`${tasks.length} tasks × ${arms.length} arm${arms.length === 1 ? '' : 's'} (${arms.join(', ')}) × ${repeats} repeats = ${runs} runs.`);
    console.log(`At about $${each.toFixed(2)} a run, roughly $${(runs * each).toFixed(0)}. The 1.3 task runs averaged $0.17 on Sonnet; these prompts ask for more, so expect more.`);
    return;
  }
  const agent = AGENTS[args.agent];
  if (!agent) throw new Error(`Give --agent ${Object.keys(AGENTS).join('|')}`);
  if (!REACH_ARMS.includes(args.arm)) throw new Error(`Give --arm ${REACH_ARMS.join('|')}`);
  if ((args.arm === 'plugin' || args.arm === 'mcp') && args.agent === 'codex') throw new Error('The plugin and mcp arms run on Claude Code only.');
  // a paid run states how big it may get
  const count = tasks.length * repeats;
  const limit = args['max-runs'];
  const maxRuns = typeof limit === 'string' ? Number(limit) : NaN;
  if (limit !== undefined && !(Number.isInteger(maxRuns) && maxRuns > 0)) throw new Error('--max-runs needs a positive integer');
  if (limit === undefined && !agent.free) throw new Error(`This plans ${count} paid runs. State a limit: --max-runs N. No runs started.`);
  if (count > maxRuns) throw new Error(`The plan for ${count} runs exceeds --max-runs ${maxRuns}. No runs started.`);
  const base = join(WORK, 'base-bundled');
  if (!existsSync(join(base, 'arm.json'))) throw new Error(`${base} is not prepared. Run: node evals/prepare.mjs --arm bundled`);
  const mcpServer = join(REPO, 'react-hooklink-ai', 'dist', 'mcp.js');
  if ((args.arm === 'plugin' || args.arm === 'mcp') && !existsSync(mcpServer)) throw new Error('Build the MCP server first: npm run build --workspace react-hooklink-ai');

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const out = args.out ? String(args.out) : join(EVALS, 'results', `reach-${args.agent}-${args.arm}-${stamp}`);
  mkdirSync(join(out, 'logs'), { recursive: true });
  const meta = {
    measure: 'default-reach',
    agent: args.agent,
    agentVersion: agent.version(),
    model: args.model ?? null,
    arm: args.arm,
    install: JSON.parse(readFileSync(join(base, 'arm.json'), 'utf8')),
    tasks: tasks.map((t) => t.id),
    repeats,
    timeoutMinutes: Number(args.timeout),
    node: process.version,
    started: new Date().toISOString(),
  };
  writeFileSync(join(out, 'meta.json'), JSON.stringify(meta, null, 2));
  console.log(`${args.agent} (${meta.agentVersion}) on ${args.arm}: ${tasks.length} tasks × ${repeats} → ${out}`);

  const one = async ({ task, repeat }) => {
    const id = `${task.id}-r${repeat}-${randomBytes(3).toString('hex')}`;
    const appDir = join(WORK, 'runs', `reach-${args.agent}-${args.arm}-${id}`);
    rmSync(appDir, { recursive: true, force: true });
    mkdirSync(join(WORK, 'runs'), { recursive: true });
    sh('cp', ['-a', base, appDir]);
    rmSync(join(appDir, 'arm.json'), { force: true });
    if (args.arm === 'pointer') appendFileSync(join(appDir, 'AGENTS.md'), `\n${POINTER}\n`);
    let pluginDir;
    if (args.arm === 'plugin') {
      // A copy of the plugin for this run without its hosted server, since runs have no network: the local server
      // is given the same way as in the mcp arm, so the two arms differ only by the plugin's skills.
      pluginDir = `${appDir}-plugin`;
      rmSync(pluginDir, { recursive: true, force: true });
      cpSync(join(REPO, 'hooklink-claude-plugin'), pluginDir, { recursive: true });
      rmSync(join(pluginDir, '.mcp.json'));
    }
    sh('git', ['init', '-q'], { cwd: appDir });
    sh('git', ['add', '-A'], { cwd: appDir });
    sh('git', ['-c', 'user.email=eval@example.invalid', '-c', 'user.name=eval', 'commit', '-qm', 'start'], { cwd: appDir });

    const ran = await agent.run({
      appDir,
      task,
      prompt: task.prompt,
      model: args.model,
      timeoutMs: Number(args.timeout) * 60_000,
      mcpServer: args.arm === 'mcp' || args.arm === 'plugin' ? mcpServer : undefined,
      pluginDir,
    });
    const reach = reachOf(appDir, task);
    const typechecks = await typeCheck(appDir);
    writeFileSync(join(out, 'logs', `${id}.log`), String(ran.log ?? '').slice(-2_000_000));
    const record = {
      id,
      task: task.id,
      area: task.area,
      repeat,
      agent: args.agent,
      arm: args.arm,
      ...reach,
      typechecks,
      exitCode: ran.exitCode,
      timedOut: ran.timedOut,
      error: ran.error ?? null,
      ms: ran.ms,
      tokens: ran.tokens,
      costUsd: ran.costUsd,
      turns: ran.turns,
      model: ran.model ?? args.model ?? null,
      opened: ran.opened,
      read: ran.read ?? [],
      toolCalls: ran.toolCalls ?? null,
      toolErrors: ran.toolErrors ?? null,
      sandboxBlocked: !!ran.sandboxBlocked,
      mcpCalls: ran.mcpCalls ?? 0,
    };
    record.docsRead = readDocs(record);
    // The fake agents use no tokens; they count, since they are what checks the harness.
    record.invalid = args.agent.startsWith('fake-') ? null : invalidReason(record);
    appendFileSync(join(out, 'results.jsonl'), `${JSON.stringify(record)}\n`);
    if (!args.keep) {
      rmSync(appDir, { recursive: true, force: true });
      if (pluginDir) rmSync(pluginDir, { recursive: true, force: true });
    }
    const mark = record.invalid ? 'LEFT OUT' : record.used ? `uses ${record.exports.join(', ') || record.packages.join(', ')}` : 'no Hooklink';
    console.log(`${task.id} #${repeat}  ${mark}${record.invalid ? `  (${record.invalid})` : ''}`);
  };

  const queue = [];
  for (let r = 1; r <= repeats; r++) for (const task of tasks) queue.push({ task, repeat: r });
  await Promise.all(Array.from({ length: Math.max(1, Number(args.concurrency)) }, async () => {
    while (queue.length) await one(queue.shift());
  }));
  console.log(`Done. Summarise with: node evals/reach-report.mjs ${out}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(2);
  });
}
