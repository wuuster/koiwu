// Runs one agent on one arm: every chosen task, several times, each in a fresh copy of the arm's app.
//
//   node evals/run.mjs --dry-run --arm pointer --repeats 1 --cost-per-run 0.17
//   node evals/run.mjs --agent claude --arm baseline --repeats 5 --max-runs 120
//   node evals/run.mjs --agent codex --arm bundled --tasks heldout --model gpt-5.5-codex --max-runs 40
//   node evals/run.mjs --agent reference --arm baseline --repeats 1     checks every task can pass
//   node evals/run.mjs --agent noop --arm baseline --repeats 1          checks the grader fails a wrong answer
//
// Options: --tasks dev|heldout|all|<id,id> (default dev), --repeats N (5), --concurrency N (2), --model <name>,
// --timeout <minutes> (15), --out <folder> (evals/results/<agent>-<arm>-<time>), --keep (leave the apps on disk),
// --first-repeat N (1; number the repeats from N, to add repeats to an earlier pass: `--first-repeat 3 --repeats 3` runs 3 to 5),
// --codex-sandbox workspace-write|none (Codex only; `none` where Codex's own sandbox cannot start, on an isolated machine).
// claude and codex cost money and need a limit: --max-runs N (refuse a bigger plan) or, on Claude Code only,
// --stop-after-usd D (start no more once reported spend reaches D). --dry-run plans a run and starts nothing.
// Results go to <out>/results.jsonl, one line per run, and <out>/meta.json. Summarise with evals/report.mjs.
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { agents, invalidReason, readDocs } from './lib/agents.mjs';
import { ARMS, EVALS, POINTER, REPO, WORK, pickTasks, sh, tarballArm, usesMcp } from './lib/common.mjs';
import { grade } from './lib/grade.mjs';

// An ignored typo in --dry-run or --repeats can start an unintended paid batch.
const string = { type: 'string' };
const { values: args, tokens: given } = parseArgs({
  tokens: true,
  options: {
    arm: string, agent: string, tasks: string, repeats: string, concurrency: string, model: string, timeout: string, out: string,
    'first-repeat': string, 'codex-sandbox': string, 'max-runs': string, 'stop-after-usd': string, 'cost-per-run': string,
    'dry-run': { type: 'boolean' }, keep: { type: 'boolean' },
  },
});
function fail(message) {
  console.error(message);
  process.exit(2);
}
const flags = given.filter((t) => t.kind === 'option').map((t) => t.name);
const twice = flags.find((name, i) => flags.indexOf(name) !== i);
if (twice) fail(`--${twice} is given twice`);
function positive(key, fallback, integer = true) {
  if (args[key] === undefined) return fallback;
  const n = Number(args[key]);
  if (!Number.isFinite(n) || n <= 0 || (integer && !Number.isSafeInteger(n))) fail(`--${key} needs a positive ${integer ? 'integer' : 'number'}`);
  return n;
}
const firstRepeat = positive('first-repeat', 1);
const repeats = positive('repeats', 5);
const concurrency = positive('concurrency', 2);
const timeout = positive('timeout', 15, false);
const maxRuns = positive('max-runs', Infinity);
const stopAfter = positive('stop-after-usd', undefined, false);
const sandbox = args['codex-sandbox'] ?? 'workspace-write';
if (timeout * 60_000 > 2 ** 31 - 1) fail('--timeout exceeds the timer limit');
if (!['workspace-write', 'none'].includes(sandbox)) fail('--codex-sandbox is workspace-write or none');
if (!ARMS.includes(args.arm)) fail(`Give --arm ${ARMS.join('|')}`);
if (!Object.hasOwn(agents, args.agent) && !(args['dry-run'] && args.agent === undefined)) fail(`Give --agent ${Object.keys(agents).join('|')}`);
if (usesMcp(args.arm) && args.agent && args.agent !== 'claude') fail('MCP arms require --agent claude');
if (stopAfter && args.agent && args.agent !== 'claude') fail('--stop-after-usd requires --agent claude, which reports spend');
const tasks = pickTasks(args.tasks ?? 'dev');
const count = tasks.length * repeats;
if (!Number.isSafeInteger(count) || !Number.isSafeInteger(firstRepeat + repeats)) fail('Too many repeats');
if (count > maxRuns) fail(`The plan for ${count} runs exceeds --max-runs ${maxRuns}. No runs started.`);
if (args['dry-run']) {
  const each = positive('cost-per-run', undefined, false);
  console.log(`${args.arm} (${tarballArm(args.arm)} install): ${tasks.length} tasks × ${repeats} repeat${repeats === 1 ? '' : 's'} = ${count} runs. No agent started.`);
  if (each) console.log(`Estimate at $${each}/run: $${(count * each).toFixed(2)}.`);
  process.exit(0);
}
if (args['cost-per-run'] !== undefined) fail('--cost-per-run is only an estimate for --dry-run');
const agent = agents[args.agent];
// A paid run states how big it may get: left to the defaults, one command is 120 runs.
if (!agent.free && maxRuns === Infinity && stopAfter === undefined) {
  fail(`This plans ${count} paid runs. State a limit: --max-runs N${args.agent === 'claude' ? ' or --stop-after-usd D' : ''}. No runs started.`);
}

const base = join(WORK, `base-${tarballArm(args.arm)}`);
if (!existsSync(join(base, 'arm.json'))) {
  console.error(`${base} is not prepared. Run: node evals/prepare.mjs --arm ${tarballArm(args.arm)} ...`);
  process.exit(2);
}

const install = JSON.parse(readFileSync(join(base, 'arm.json'), 'utf8'));
const hint = args.arm === 'pointer' ? POINTER : undefined;
// The historical arm uses the checkout's server. For a matched comparison use the installed server.
const mcpServer = args.arm === 'mcp-bundled'
  ? join(base, 'node_modules/@koiwu/react-hooklink-ai/dist/mcp.js')
  : args.arm === 'mcp' ? join(REPO, 'react-hooklink-ai/dist/mcp.js') : undefined;
if (mcpServer && !existsSync(mcpServer)) fail(`Missing MCP server: ${mcpServer}`);
for (const tool of ['tsc', 'vitest']) {
  if (!existsSync(join(base, 'node_modules/.bin', tool))) fail(`Missing grader executable ${tool} in ${base}. No runs started.`);
}
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const out = args.out ? String(args.out) : join(EVALS, 'results', `${args.agent}-${args.arm}-${stamp}`);
if (existsSync(join(out, 'meta.json')) || existsSync(join(out, 'results.jsonl'))) fail(`Results already exist in ${out}. Use a fresh --out folder.`);
const version = agent.version();
if (!version) fail(`Could not read the ${args.agent} version. No runs started.`);
mkdirSync(join(out, 'logs'), { recursive: true });

writeFileSync(
  join(out, 'meta.json'),
  JSON.stringify(
    {
      agent: args.agent,
      agentVersion: version,
      model: args.model ?? null,
      codexSandbox: args.agent === 'codex' ? sandbox : undefined,
      arm: args.arm,
      install,
      hint,
      concurrency,
      stopAfterUsd: stopAfter,
      tasks: tasks.map((t) => t.id),
      repeats,
      firstRepeat,
      timeoutMinutes: timeout,
      node: process.version,
      started: new Date().toISOString(),
    },
    null,
    2,
  ),
  { flag: 'wx' },
);
console.log(`${args.agent} (${version}) on ${args.arm}: ${tasks.length} tasks × ${repeats} (repeats ${firstRepeat} to ${firstRepeat + repeats - 1}) → ${out}`);

let spent = 0;
let stopReason;

async function one({ task, repeat }) {
  const started = Date.now();
  const id = `${task.id}-r${repeat}-${randomBytes(3).toString('hex')}`;
  const appDir = join(WORK, 'runs', `${args.agent}-${args.arm}-${id}`);
  rmSync(appDir, { recursive: true, force: true });
  mkdirSync(join(WORK, 'runs'), { recursive: true });
  // on macOS a copy-on-write clone: just as separate, and about half a second sooner
  sh('cp', [process.platform === 'darwin' ? '-ac' : '-a', base, appDir]);
  rmSync(join(appDir, 'arm.json'), { force: true });
  if (existsSync(join(task.dir, 'files'))) sh('cp', ['-a', `${join(task.dir, 'files')}/.`, appDir]);
  if (hint) appendFileSync(join(appDir, 'AGENTS.md'), `\n${hint}\n`);
  sh('git', ['init', '-q'], { cwd: appDir });
  sh('git', ['add', '-A'], { cwd: appDir });
  sh('git', ['-c', 'user.email=eval@example.invalid', '-c', 'user.name=eval', 'commit', '-qm', 'start'], { cwd: appDir });

  const setupMs = Date.now() - started;
  const ran = await agent.run({
    appDir,
    task,
    prompt: task.prompt,
    model: args.model,
    timeoutMs: timeout * 60_000,
    codexSandbox: sandbox,
    mcpServer,
  });
  // Block further launches as soon as the CLI returns, before waiting for grading.
  if (stopAfter) {
    if (!Number.isFinite(ran.costUsd) || ran.costUsd < 0) {
      stopReason = 'The agent did not report a valid cost.';
      process.exitCode = 1;
    } else {
      spent += ran.costUsd;
      // A sum such as ten $0.10 runs can be just below $1 in floating point.
      if (spent >= stopAfter - Number.EPSILON * next * stopAfter) stopReason ??= `Reported spend reached --stop-after-usd ${stopAfter}.`;
    }
  }
  const grading = Date.now();
  let changed = [];
  let graded;
  try {
    changed = sh('git', ['status', '--porcelain'], { cwd: appDir }).stdout.split('\n').filter(Boolean).map((l) => l.slice(3));
    graded = await grade(appDir, task);
  } catch (error) {
    // an app broken badly enough to stop the grader fails, and what the run cost is still recorded
    const failed = (output) => ({ pass: false, output });
    graded = { pass: false, checks: { types: failed(String(error)), tests: failed(''), imports: { pass: false, problems: [] } } };
  }
  const gradeMs = Date.now() - grading;
  writeFileSync(join(out, 'logs', `${id}.log`), String(ran.log ?? '').slice(-2_000_000));
  const record = {
    id,
    task: task.id,
    area: task.area,
    heldOut: !!task.heldOut,
    repeat,
    agent: args.agent,
    arm: args.arm,
    pass: graded.pass,
    checks: { types: graded.checks.types.pass, tests: graded.checks.tests.pass, imports: graded.checks.imports.pass },
    problems: graded.checks.imports.problems,
    failure: graded.pass ? null : (graded.checks.types.output || graded.checks.tests.output || '').slice(-1500),
    exitCode: ran.exitCode,
    timedOut: ran.timedOut,
    error: ran.error ?? null,
    ms: ran.ms,
    setupMs,
    gradeMs,
    tokens: ran.tokens,
    cache: ran.cache,
    costUsd: ran.costUsd,
    turns: ran.turns,
    model: ran.model ?? args.model ?? null,
    opened: ran.opened,
    seen: ran.seen ?? [],
    read: ran.read ?? [],
    toolCalls: ran.toolCalls ?? null,
    toolErrors: ran.toolErrors ?? null,
    sandboxBlocked: !!ran.sandboxBlocked,
    ...(mcpServer ? { mcpCalls: ran.mcpCalls ?? 0, mcpChars: ran.mcpChars ?? 0 } : {}),
    changed,
  };
  record.docsRead = readDocs(record);
  record.invalid = invalidReason(record);
  const cleanup = Date.now();
  try {
    if (!args.keep) rmSync(appDir, { recursive: true, force: true });
  } finally {
    // Preserve spend and diagnostics even if a temporary folder could not be removed.
    record.cleanupMs = Date.now() - cleanup;
    record.totalMs = Date.now() - started;
    appendFileSync(join(out, 'results.jsonl'), `${JSON.stringify(record)}\n`);
  }
  const mark = record.invalid ? 'LEFT OUT' : graded.pass ? 'pass' : 'FAIL';
  console.log(`${mark}  ${task.id} #${repeat}  ${(ran.ms / 1000).toFixed(0)}s${record.docsRead ? '  (read the docs)' : ''}${record.invalid ? `  (${record.invalid})` : ''}`);
}

let next = 0;
const workers = Array.from({ length: Math.min(concurrency, count) }, async () => {
  while (!stopReason && next < count) {
    const i = next++;
    await one({ task: tasks[i % tasks.length], repeat: firstRepeat + Math.floor(i / tasks.length) });
  }
});
await Promise.all(workers);
if (stopReason) {
  console.error(`${stopReason} ${count - next} runs left unstarted. Already running jobs were allowed to finish.`);
  if (next < count) process.exitCode = 1;
}
console.log(`Done. Summarise with: node evals/report.mjs ${out}`);
