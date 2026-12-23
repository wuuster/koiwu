// Runs one agent on one arm: every chosen task, several times, each in a fresh copy of the arm's app.
//
//   node evals/run.mjs --agent claude --arm baseline --repeats 5
//   node evals/run.mjs --agent codex --arm bundled --tasks heldout --model gpt-5.5-codex
//   node evals/run.mjs --agent reference --arm baseline --repeats 1     checks every task can pass
//   node evals/run.mjs --agent noop --arm baseline --repeats 1          checks the grader fails a wrong answer
//
// Options: --tasks dev|heldout|all|<id,id> (default dev), --repeats N (5), --concurrency N (2), --model <name>,
// --timeout <minutes> (15), --out <folder> (evals/results/<agent>-<arm>-<time>), --keep (leave the apps on disk),
// --first-repeat N (1; number the repeats from N, to add repeats to an earlier pass: `--first-repeat 3 --repeats 3` runs 3 to 5),
// --codex-sandbox workspace-write|none (Codex only; `none` where Codex's own sandbox cannot start, on an isolated machine).
// Results go to <out>/results.jsonl, one line per run, and <out>/meta.json. Summarise with evals/report.mjs.
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { agents, invalidReason, readDocs } from './lib/agents.mjs';
import { ARMS, EVALS, POINTER, REPO, WORK, parseArgs, pickTasks, sh, tarballArm } from './lib/common.mjs';
import { grade } from './lib/grade.mjs';

const args = parseArgs(process.argv.slice(2), { tasks: 'dev', repeats: '5', concurrency: '2', timeout: '15', 'codex-sandbox': 'workspace-write', 'first-repeat': '1' });
const firstRepeat = Number(args['first-repeat']);
if (!Number.isInteger(firstRepeat) || firstRepeat < 1) {
  console.error('--first-repeat is a whole number from 1');
  process.exit(2);
}
if (!['workspace-write', 'none'].includes(String(args['codex-sandbox']))) {
  console.error('--codex-sandbox is workspace-write or none');
  process.exit(2);
}
const agent = agents[args.agent];
if (!agent) {
  console.error(`Give --agent ${Object.keys(agents).join('|')}`);
  process.exit(2);
}
if (!ARMS.includes(args.arm)) {
  console.error(`Give --arm ${ARMS.join('|')}`);
  process.exit(2);
}

const base = join(WORK, `base-${tarballArm(args.arm)}`);
if (!existsSync(join(base, 'arm.json'))) {
  console.error(`${base} is not prepared. Run: node evals/prepare.mjs --arm ${tarballArm(args.arm)} ...`);
  process.exit(2);
}

const tasks = pickTasks(String(args.tasks));
const repeats = Number(args.repeats);
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const out = args.out ? String(args.out) : join(EVALS, 'results', `${args.agent}-${args.arm}-${stamp}`);
mkdirSync(join(out, 'logs'), { recursive: true });

const version = agent.version();
writeFileSync(
  join(out, 'meta.json'),
  JSON.stringify(
    {
      agent: args.agent,
      agentVersion: version,
      model: args.model ?? null,
      codexSandbox: args.agent === 'codex' ? String(args['codex-sandbox']) : undefined,
      arm: args.arm,
      install: JSON.parse(readFileSync(join(base, 'arm.json'), 'utf8')),
      tasks: tasks.map((t) => t.id),
      repeats,
      firstRepeat,
      timeoutMinutes: Number(args.timeout),
      node: process.version,
      started: new Date().toISOString(),
    },
    null,
    2,
  ),
);
console.log(`${args.agent} (${version}) on ${args.arm}: ${tasks.length} tasks × ${repeats} (repeats ${firstRepeat} to ${firstRepeat + repeats - 1}) → ${out}`);

// The mcp arm: the server built from this checkout, answering from whatever the app has installed.
const mcpServer = join(REPO, 'react-hooklink-ai', 'dist', 'mcp.js');
if (args.arm === 'mcp' && (args.agent !== 'claude' || !existsSync(mcpServer))) {
  console.error('The mcp arm runs on Claude Code only, with the server built: npm run build --workspace react-hooklink-ai');
  process.exit(2);
}

const jobs = [];
for (let r = firstRepeat; r < firstRepeat + repeats; r++) for (const task of tasks) jobs.push({ task, repeat: r });

async function one({ task, repeat }) {
  const id = `${task.id}-r${repeat}-${randomBytes(3).toString('hex')}`;
  const appDir = join(WORK, 'runs', `${args.agent}-${args.arm}-${id}`);
  rmSync(appDir, { recursive: true, force: true });
  mkdirSync(join(WORK, 'runs'), { recursive: true });
  sh('cp', ['-a', base, appDir]);
  rmSync(join(appDir, 'arm.json'), { force: true });
  if (existsSync(join(task.dir, 'files'))) sh('cp', ['-a', `${join(task.dir, 'files')}/.`, appDir]);
  if (args.arm === 'pointer') appendFileSync(join(appDir, 'AGENTS.md'), `\n${POINTER}\n`);
  sh('git', ['init', '-q'], { cwd: appDir });
  sh('git', ['add', '-A'], { cwd: appDir });
  sh('git', ['-c', 'user.email=eval@example.invalid', '-c', 'user.name=eval', 'commit', '-qm', 'start'], { cwd: appDir });

  const ran = await agent.run({
    appDir,
    task,
    prompt: task.prompt,
    model: args.model,
    timeoutMs: Number(args.timeout) * 60_000,
    codexSandbox: String(args['codex-sandbox']),
    mcpServer: args.arm === 'mcp' ? mcpServer : undefined,
  });
  const changed = sh('git', ['status', '--porcelain'], { cwd: appDir })
    .stdout.split('\n')
    .filter(Boolean)
    .map((l) => l.slice(3));
  const graded = await grade(appDir, task);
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
    tokens: ran.tokens,
    costUsd: ran.costUsd,
    turns: ran.turns,
    model: ran.model ?? args.model ?? null,
    opened: ran.opened,
    seen: ran.seen ?? [],
    read: ran.read ?? [],
    toolCalls: ran.toolCalls ?? null,
    toolErrors: ran.toolErrors ?? null,
    sandboxBlocked: !!ran.sandboxBlocked,
    ...(args.arm === 'mcp' ? { mcpCalls: ran.mcpCalls ?? 0, mcpChars: ran.mcpChars ?? 0 } : {}),
    changed,
  };
  record.docsRead = readDocs(record);
  record.invalid = invalidReason(record);
  appendFileSync(join(out, 'results.jsonl'), `${JSON.stringify(record)}\n`);
  if (!args.keep) rmSync(appDir, { recursive: true, force: true });
  const mark = record.invalid ? 'LEFT OUT' : graded.pass ? 'pass' : 'FAIL';
  console.log(`${mark}  ${task.id} #${repeat}  ${(ran.ms / 1000).toFixed(0)}s${record.docsRead ? '  (read the docs)' : ''}${record.invalid ? `  (${record.invalid})` : ''}`);
  return record;
}

const queue = jobs.slice();
const workers = Array.from({ length: Math.max(1, Number(args.concurrency)) }, async () => {
  while (queue.length) await one(queue.shift());
});
await Promise.all(workers);
console.log(`Done. Summarise with: node evals/report.mjs ${out}`);
