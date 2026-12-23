// Summarises one or more result folders from run.mjs as Markdown.
//
//   node evals/report.mjs evals/results/claude-baseline-* evals/results/claude-bundled-* [--out report.md]
//
// Pass rate is the share of runs that passed, in percent. The spread is the lowest and highest pass rate of a single
// repeat (one run of every task).
//
// There is no fixed bar (since 2026-12-21): the docs arms are expected to do better than Baseline, and the report says
// where the numbers are. For each docs arm against Baseline it gives the pass rate difference in points and the change
// per task in cost, turns and time, each with a 95% bootstrap interval (lib/stats.mjs), and reads each as better,
// worse, or no clear change when the interval crosses zero. Regressions come first: what reads worse, and task areas
// that passed less often.
//
// --previous <folder,folder> takes an earlier release's results and compares its Bundled arm with this one. The mcp arm
// is compared with Baseline and Pointer; results from another Claude Code version or model are warned about.
// The development and held-out tasks are reported apart; the held-out tasks run once at the end.
// Runs that never started, or whose tools all failed, are left out of every figure and listed at the end, unless the same
// agent, arm, task and repeat was run again and counted.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { invalidReason, readDocs } from './lib/agents.mjs';
import { ARMS, parseArgs } from './lib/common.mjs';
import { pairedChange, pairedDifference, reading, stillLeftOut } from './lib/stats.mjs';
const args = parseArgs(process.argv.slice(2));
const folders = args._;
if (folders.length === 0) {
  console.error('Give one or more result folders.');
  process.exit(2);
}

const all = [];
const metas = [];
for (const folder of folders) {
  const file = join(folder, 'results.jsonl');
  if (!existsSync(file)) continue;
  metas.push(JSON.parse(readFileSync(join(folder, 'meta.json'), 'utf8')));
  for (const line of readFileSync(file, 'utf8').split('\n')) if (line.trim()) all.push(JSON.parse(line));
}
// Older results lack these fields: work them out the same way run.mjs now does.
for (const r of all) {
  if (!('invalid' in r)) r.invalid = invalidReason(r);
  r.docsRead = readDocs(r);
}
const records = all.filter((r) => !r.invalid);
const leftOut = stillLeftOut(
  all.filter((r) => r.invalid),
  records,
);

const pct = (n, d) => (d === 0 ? null : (100 * n) / d);
const fmt = (v) => (v === null || v === undefined ? '–' : `${v.toFixed(1)}`);
const median = (xs) => {
  const s = xs.filter((x) => typeof x === 'number').sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : null;
};

function summarise(rows) {
  const byRepeat = new Map();
  for (const r of rows) {
    const list = byRepeat.get(r.repeat) ?? [];
    list.push(r);
    byRepeat.set(r.repeat, list);
  }
  const repeatRates = [...byRepeat.values()].map((list) => pct(list.filter((r) => r.pass).length, list.length));
  return {
    runs: rows.length,
    rate: pct(rows.filter((r) => r.pass).length, rows.length),
    min: repeatRates.length ? Math.min(...repeatRates) : null,
    max: repeatRates.length ? Math.max(...repeatRates) : null,
    docs: pct(rows.filter((r) => r.docsRead).length, rows.length),
    cost: rows.some((r) => typeof r.costUsd === 'number') ? rows.reduce((a, r) => a + (r.costUsd ?? 0), 0) / rows.filter((r) => typeof r.costUsd === 'number').length : null,
    turns: median(rows.map((r) => r.turns)),
    seconds: median(rows.map((r) => r.ms / 1000)),
    tokens: median(rows.map((r) => (r.tokens ? r.tokens.input + r.tokens.output : null))),
  };
}

const agentsSeen = [...new Set(all.map((r) => r.agent))];
const lines = ['# Hooklink agent evals', ''];
lines.push(`Runs counted: ${records.length}. Left out: ${leftOut.length} (listed at the end). Agents: ${agentsSeen.join(', ') || 'none'}.`, '');
for (const meta of metas) {
  const pkgs = meta.install.installed.map((p) => `${p.name}@${p.version}${p.agentsMd ? ' (with docs)' : ''}`).join(', ');
  lines.push(`- ${meta.agent} ${meta.agentVersion}${meta.model ? `, model ${meta.model}` : ''}${meta.codexSandbox ? `, sandbox ${meta.codexSandbox}` : ''}, arm ${meta.arm}: ${pkgs}, ${meta.repeats} repeats, started ${meta.started}`);
}
lines.push('');

const verdicts = [];
for (const set of ['dev', 'heldout']) {
  const rows = records.filter((r) => (set === 'dev' ? !r.heldOut : r.heldOut));
  if (!rows.length) continue;
  lines.push(`## ${set === 'dev' ? 'Development tasks' : 'Held-out tasks'}`, '');
  lines.push('| Agent | Arm | Runs | Pass rate | Spread (per repeat) | vs Baseline | Read a docs page | Mean cost ($) | Median turns | Median time (s) | Median tokens |');
  lines.push('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const agent of agentsSeen) {
    const base = summarise(rows.filter((r) => r.agent === agent && r.arm === 'baseline'));
    for (const arm of ARMS) {
      const s = summarise(rows.filter((r) => r.agent === agent && r.arm === arm));
      if (!s.runs) continue;
      const delta = arm !== 'baseline' && base.runs ? s.rate - base.rate : null;
      lines.push(
        `| ${agent} | ${arm} | ${s.runs} | ${fmt(s.rate)}% | ${fmt(s.min)}–${fmt(s.max)}% | ${delta === null ? '–' : `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} pts`} | ${fmt(s.docs)}% | ${s.cost === null ? '–' : s.cost.toFixed(3)} | ${s.turns ?? '–'} | ${fmt(s.seconds)} | ${s.tokens ?? '–'} |`,
      );
    }
  }
  lines.push('');

  lines.push('### By area', '');
  const areas = [...new Set(rows.map((r) => r.area))].sort();
  lines.push(`| Agent | Arm | ${areas.join(' | ')} |`, `|---|---|${areas.map(() => '---:').join('|')}|`);
  for (const agent of agentsSeen) {
    for (const arm of ARMS) {
      const mine = rows.filter((r) => r.agent === agent && r.arm === arm);
      if (!mine.length) continue;
      lines.push(`| ${agent} | ${arm} | ${areas.map((a) => `${fmt(summarise(mine.filter((r) => r.area === a)).rate)}%`).join(' | ')} |`);
      if (arm !== 'baseline') {
        for (const area of areas) {
          const b = summarise(rows.filter((r) => r.agent === agent && r.arm === 'baseline' && r.area === area));
          const a = summarise(mine.filter((r) => r.area === area));
          if (b.runs && a.runs && a.rate < b.rate) verdicts.push({ agent, worse: `${arm} passed less often than Baseline on ${area}${set === 'heldout' ? ' (held-out tasks)' : ''}: ${fmt(a.rate)}% vs ${fmt(b.rate)}%` });
        }
      }
    }
  }
  lines.push('');

  lines.push('### By task', '');
  const tasks = [...new Set(rows.map((r) => r.task))].sort();
  const cols = agentsSeen.flatMap((agent) => ARMS.filter((arm) => rows.some((r) => r.agent === agent && r.arm === arm)).map((arm) => ({ agent, arm })));
  lines.push(`| Task | ${cols.map((c) => `${c.agent} ${c.arm}`).join(' | ')} |`, `|---|${cols.map(() => '---:').join('|')}|`);
  for (const task of tasks) {
    const cells = cols.map(({ agent, arm }) => {
      const mine = rows.filter((r) => r.task === task && r.agent === agent && r.arm === arm);
      return mine.length ? `${mine.filter((r) => r.pass).length}/${mine.length}` : '–';
    });
    lines.push(`| ${task} | ${cells.join(' | ')} |`);
  }
  lines.push('');
}

// The paired comparison of each docs arm against Baseline, per agent and per task set.
const MEASURES = [
  { key: 'cost', label: 'cost', value: (r) => r.costUsd },
  { key: 'turns', label: 'turns', value: (r) => r.turns },
  { key: 'time', label: 'time', value: (r) => r.ms },
];
const signed = (x, unit) => (unit === 'pts' ? `${x >= 0 ? '+' : ''}${(100 * x).toFixed(1)} pts` : `${x >= 0 ? '+' : ''}${(100 * x).toFixed(1)}%`);
const showChange = (c, unit = '%') => (c ? `${signed(c.change ?? c.difference, unit)} (${signed(c.low, unit)} to ${signed(c.high, unit)})` : '–');

const comparisons = [];
for (const set of ['dev', 'heldout']) {
  const rows = records.filter((r) => (set === 'dev' ? !r.heldOut : r.heldOut));
  for (const agent of agentsSeen) {
    const baseRows = rows.filter((r) => r.agent === agent && r.arm === 'baseline');
    if (!baseRows.length) continue;
    for (const arm of ARMS.filter((a) => a !== 'baseline')) {
      const armRows = rows.filter((r) => r.agent === agent && r.arm === arm);
      if (!armRows.length) continue;
      const tasks = [...new Set(armRows.map((r) => r.task))].filter((t) => baseRows.some((r) => r.task === t));
      const of = (list, task, value) => list.filter((r) => r.task === task).map(value).filter((v) => typeof v === 'number');
      const c = { set, agent, arm, tasks: tasks.length };
      c.pass = pairedDifference(tasks.map((task) => ({ task, arm: of(armRows, task, (r) => (r.pass ? 1 : 0)), base: of(baseRows, task, (r) => (r.pass ? 1 : 0)) })));
      for (const m of MEASURES) c[m.key] = pairedChange(tasks.map((task) => ({ task, arm: of(armRows, task, m.value), base: of(baseRows, task, m.value) })));
      c.repeats = Math.min(...tasks.map((t) => armRows.filter((r) => r.task === t).length), ...tasks.map((t) => baseRows.filter((r) => r.task === t).length));
      comparisons.push(c);
    }
  }
}

if (comparisons.length) {
  lines.push('## Against Baseline, per task', '');
  lines.push(
    'Pass rate is the mean over tasks of the arm\'s pass rate minus Baseline\'s, in points. Cost, turns and time are the geometric mean over tasks of the arm\'s mean divided by Baseline\'s, minus one, so negative is less. Each has its 95% bootstrap interval.',
    '',
  );
  lines.push('| Tasks | Agent | Arm | Tasks compared | Runs per task (fewest) | Pass rate | Cost | Turns | Time |', '|---|---|---|---:|---:|---:|---:|---:|---:|');
  for (const c of comparisons) {
    lines.push(`| ${c.set === 'dev' ? 'development' : 'held out'} | ${c.agent} | ${c.arm} | ${c.tasks} | ${c.repeats} | ${showChange(c.pass, 'pts')} | ${showChange(c.cost)} | ${showChange(c.turns)} | ${showChange(c.time)} |`);
  }
  lines.push('');
}

// Runs of different releases of an agent or a model are not a clean comparison.
const differing = (values) => [...new Set(values.filter(Boolean))];
const versionsSeen = differing(metas.map((m) => m.agentVersion && `${m.agent} ${m.agentVersion}`));
const modelsSeen = differing(records.map((r) => r.model && `${r.agent} ${r.model}`));
const warnings = [];
if (versionsSeen.length > agentsSeen.length) warnings.push(`These results come from different versions of the agent (${versionsSeen.join('; ')}), so part of any difference may be the agent's.`);
if (modelsSeen.length > agentsSeen.length) warnings.push(`These results come from different models (${modelsSeen.join('; ')}), so part of any difference may be the model's.`);

// A task Baseline always passes cannot show a gain in pass rate.
const ceiling = [...new Set(records.map((r) => r.task))].sort().filter((task) => {
  const base = records.filter((r) => r.task === task && r.arm === 'baseline');
  return base.length > 0 && base.every((r) => r.pass);
});
if (ceiling.length) warnings.push(`Baseline passes every run of ${ceiling.length} task(s), so their pass rate cannot improve: ${ceiling.join(', ')}.`);
if (warnings.length) lines.push('## Warnings', '', ...warnings.map((w) => `- ${w}`), '');

// What the MCP arm cost in calls, and how often the server was not asked at all.
const served = records.filter((r) => r.arm === 'mcp');
if (served.length) {
  const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
  lines.push('## The MCP server', '', 'Tokens added are estimated from the length of what the tools returned, four characters to a token.', '');
  lines.push('| Agent | Runs | Mean calls | Mean tokens added (estimate) | Runs that never called it |', '|---|---:|---:|---:|---:|');
  for (const agent of agentsSeen) {
    const rows = served.filter((r) => r.agent === agent);
    if (rows.length) lines.push(`| ${agent} | ${rows.length} | ${mean(rows.map((r) => r.mcpCalls ?? 0)).toFixed(1)} | ${Math.round(mean(rows.map((r) => (r.mcpChars ?? 0) / 4)))} | ${rows.filter((r) => !r.mcpCalls).length} |`);
  }
  lines.push('');
}

// The same tasks, the earlier release's Bundled arm against this one's.
if (args.previous) {
  const before = [];
  for (const folder of String(args.previous).split(',')) {
    const file = join(folder, 'results.jsonl');
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split('\n')) if (line.trim()) before.push(JSON.parse(line));
  }
  lines.push('## Against the previous release, Bundled arm', '', '| Agent | Tasks compared | Pass rate | Cost | Turns | Time |', '|---|---:|---:|---:|---:|---:|');
  for (const agent of agentsSeen) {
    const then = before.filter((r) => r.agent === agent && r.arm === 'bundled' && !invalidReason(r));
    const now = records.filter((r) => r.agent === agent && r.arm === 'bundled');
    const tasks = [...new Set(now.map((r) => r.task))].filter((t) => then.some((r) => r.task === t));
    if (!tasks.length) continue;
    const pairs = (value) => tasks.map((task) => ({ task, arm: now.filter((r) => r.task === task).map(value).filter((v) => typeof v === 'number'), base: then.filter((r) => r.task === task).map(value).filter((v) => typeof v === 'number') }));
    const pass = pairedDifference(pairs((r) => (r.pass ? 1 : 0)));
    const cells = [`${showChange(pass, 'pts')}, ${reading(pass, true)}`];
    for (const m of MEASURES) {
      const c = pairedChange(pairs(m.value));
      cells.push(c ? `${showChange(c)}, ${reading(c, false)}` : '–');
    }
    lines.push(`| ${agent} | ${tasks.length} | ${cells.join(' | ')} |`);
  }
  lines.push('');
}

lines.push('## Where the numbers are', '');
lines.push('There is no fixed bar. The docs arms are expected to do better than Baseline; each figure below reads as improved, worse, or no clear change when its 95% interval crosses zero.', '');

const regressions = verdicts.filter((v) => v.worse).map((v) => `${v.agent}: ${v.worse}.`);
for (const c of comparisons) {
  const named = `${c.agent}, ${c.arm}, ${c.set === 'dev' ? 'development' : 'held-out'} tasks`;
  if (c.pass && reading(c.pass, true) === 'worse') regressions.push(`${named}: pass rate ${showChange(c.pass, 'pts')}.`);
  for (const m of MEASURES) if (c[m.key] && reading(c[m.key], false) === 'worse') regressions.push(`${named}: ${m.label} ${showChange(c[m.key])}.`);
}
lines.push('### Regressions', '', ...(regressions.length ? regressions.map((r) => `- ${r}`) : ['None found.']), '', '### Every comparison', '');
if (!comparisons.length) lines.push('Nothing to compare: these results do not hold a Baseline and a docs arm of the same agent.');
for (const c of comparisons) {
  const parts = [];
  if (c.pass) parts.push(`pass rate ${showChange(c.pass, 'pts')}, ${reading(c.pass, true)}`);
  for (const m of MEASURES) if (c[m.key]) parts.push(`${m.label} ${showChange(c[m.key])}, ${reading(c[m.key], false)}`);
  const note = c.repeats < 5 ? ` Some tasks have fewer than 5 runs per arm (fewest ${c.repeats}), so the intervals are wide.` : '';
  lines.push(`- ${c.agent}, ${c.arm}, ${c.set === 'dev' ? 'development' : 'held-out'} tasks: ${parts.join('; ') || 'no figures'}.${note}`);
}
lines.push('');

if (leftOut.length) {
  lines.push('## Left out', '', 'These runs say nothing about the docs, so no figure above counts them. Fix the cause and run them again.', '');
  lines.push('| Agent | Arm | Task | Repeat | Why |', '|---|---|---|---:|---|');
  for (const r of leftOut) lines.push(`| ${r.agent} | ${r.arm} | ${r.task} | ${r.repeat} | ${String(r.invalid).replace(/\|/g, '/').replace(/\s+/g, ' ')} |`);
  lines.push('');
}

const text = lines.join('\n');
if (args.out) writeFileSync(String(args.out), text);
console.log(text);
