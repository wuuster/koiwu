// Summarises one or more result folders from run.mjs as Markdown.
//
//   node evals/report.mjs evals/results/claude-* [--against pointer] [--out report.md]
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
// --against changes the comparison arm (default baseline). --previous <folder,folder> compares the earlier
// release's Bundled arm with this one, independently of --against.
// The development and held-out tasks are reported apart; the held-out tasks run once at the end.
// Runs that never started or whose tools all failed count towards time and spend only. Unresolved failures appear at the end.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { invalidReason, readDocs } from './lib/agents.mjs';
import { ARMS, parseArgs, tarballArm, usesMcp } from './lib/common.mjs';
import { pairedChange, pairedDifference, reading, stillLeftOut } from './lib/stats.mjs';
const args = parseArgs(process.argv.slice(2));
const against = args.against ?? 'baseline';
if (!ARMS.includes(against)) {
  console.error(`--against must be one of ${ARMS.join(', ')}`);
  process.exit(2);
}
const label = against[0].toUpperCase() + against.slice(1);
const folders = [...new Set(args._.map((folder) => resolve(folder)))];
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
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : null;
};
const tasksOf = (rows) => new Set(rows.map((r) => r.task));
const sharedTasks = (rows, base) => {
  const ids = tasksOf(base);
  return [...tasksOf(rows)].filter((task) => ids.has(task));
};
// Only compare raw percentages for identical task sets. Paired statistics below can use partial overlap.
const sameTasks = (a, b) => a.tasks.size === b.tasks.size && [...a.tasks].every((task) => b.tasks.has(task));

function summarise(rows) {
  const byRepeat = new Map();
  for (const r of rows) {
    const list = byRepeat.get(r.repeat) ?? [];
    list.push(r);
    byRepeat.set(r.repeat, list);
  }
  const repeatRates = [...byRepeat.values()].map((list) => pct(list.filter((r) => r.pass).length, list.length));
  return {
    tasks: tasksOf(rows),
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

// A retry can replace an invalid score, but both attempts still cost time and money.
function costs(rows) {
  const known = rows.map((r) => r.costUsd).filter(Number.isFinite);
  return { spend: known.length ? known.reduce((a, b) => a + b, 0).toFixed(3) : '–', unknown: rows.length - known.length };
}

if (all.length) {
  lines.push('## All attempts', '', 'Includes retries and excluded runs. Spend sums only reported costs. Times are per-attempt medians in seconds where recorded. Total time includes setup and grading.', '');
  lines.push('| Agent | Arm | Attempts | Excluded | Reported spend ($) | Unknown costs | Agent (s) | Grading (s) | Total (s) |', '|---|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const agent of agentsSeen) {
    for (const arm of ARMS) {
      const rows = all.filter((r) => r.agent === agent && r.arm === arm);
      if (!rows.length) continue;
      const { spend, unknown } = costs(rows);
      const times = ['ms', 'gradeMs', 'totalMs'].map((key) => {
        const ms = median(rows.map((r) => r[key]));
        return ms === null ? '–' : (ms / 1000).toFixed(2);
      });
      lines.push(`| ${agent} | ${arm} | ${rows.length} | ${rows.filter((r) => r.invalid).length} | ${spend} | ${unknown} | ${times.join(' | ')} |`);
    }
  }
  const { spend, unknown } = costs(all);
  lines.push(`| All | | ${all.length} | ${all.length - records.length} | ${spend} | ${unknown} | | | |`, '');
}

const verdicts = [];
for (const set of ['dev', 'heldout']) {
  const rows = records.filter((r) => (set === 'dev' ? !r.heldOut : r.heldOut));
  if (!rows.length) continue;
  lines.push(`## ${set === 'dev' ? 'Development tasks' : 'Held-out tasks'}`, '');
  lines.push(`| Agent | Arm | Runs | Pass rate | Spread (per repeat) | vs ${label} | Read a docs page | Mean cost ($) | Median turns | Median agent time (s) | Median tokens |`);
  lines.push('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const agent of agentsSeen) {
    const base = summarise(rows.filter((r) => r.agent === agent && r.arm === against));
    for (const arm of ARMS) {
      const s = summarise(rows.filter((r) => r.agent === agent && r.arm === arm));
      if (!s.runs) continue;
      const delta = arm !== against && sameTasks(s, base) ? s.rate - base.rate : null;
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
      if (arm !== against) {
        for (const area of areas) {
          const b = rows.filter((r) => r.agent === agent && r.arm === against && r.area === area);
          const a = mine.filter((r) => r.area === area);
          // over the tasks both arms scored, so that one missing from an arm does not hide the others
          const shared = new Set(sharedTasks(a, b));
          const [now, was] = [a, b].map((list) => summarise(list.filter((r) => shared.has(r.task))));
          if (now.runs && now.rate < was.rate) verdicts.push({ agent, worse: `${arm} passed less often than ${label} on ${area}${set === 'heldout' ? ' (held-out tasks)' : ''}: ${fmt(now.rate)}% vs ${fmt(was.rate)}%` });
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

// The paired comparison against the selected arm, per agent and per task set.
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
    const baseRows = rows.filter((r) => r.agent === agent && r.arm === against);
    if (!baseRows.length) continue;
    for (const arm of ARMS.filter((a) => a !== against)) {
      const armRows = rows.filter((r) => r.agent === agent && r.arm === arm);
      if (!armRows.length) continue;
      const tasks = sharedTasks(armRows, baseRows);
      if (!tasks.length) continue;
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
  lines.push(`## Against ${label}, per task`, '');
  lines.push(
    `Pass rate is the mean over shared tasks of each arm's pass rate minus ${label}'s, in points. Cost, turns and agent time use the geometric mean of the per-task ratios to ${label}, minus one. Each has its 95% bootstrap interval.`,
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

// Release numbers can stay the same across local builds. Only compare hashes for arms sharing an install.
const hashes = new Map();
for (const meta of metas) {
  for (const pkg of meta.install.installed) {
    if (!pkg.sha256) continue;
    const key = `${meta.agent} ${tarballArm(meta.arm)} ${pkg.name}`;
    if (!hashes.has(key)) hashes.set(key, new Set());
    hashes.get(key).add(pkg.sha256);
  }
}
const changed = [...hashes].filter(([, digests]) => digests.size > 1).map(([key]) => key);
if (changed.length) warnings.push(`Different package builds were used for the same install (${changed.join(', ')}). The comparison may reflect changes in the packages.`);

// A task the comparison arm always passes cannot show a gain in pass rate.
const ceiling = [...new Set(records.map((r) => r.task))].sort().filter((task) => {
  const base = records.filter((r) => r.task === task && r.arm === against);
  return base.length > 0 && base.every((r) => r.pass);
});
if (ceiling.length) warnings.push(`${label} passes every run of ${ceiling.length} task(s), so their pass rate cannot improve: ${ceiling.join(', ')}.`);
if (warnings.length) lines.push('## Warnings', '', ...warnings.map((w) => `- ${w}`), '');

// The two MCP arms serve different packages, so keep their call counts separate.
for (const arm of ARMS.filter(usesMcp)) {
  const served = records.filter((r) => r.arm === arm);
  if (!served.length) continue;
  const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
  lines.push(`## The MCP server (${arm})`, '', 'Tokens added are estimated from the length of what the tools returned, four characters to a token.', '');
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
    const tasks = sharedTasks(now, then);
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
lines.push(`Each figure compares an arm with ${label}. An interval crossing zero means no clear change.`, '');

const regressions = verdicts.filter((v) => v.worse).map((v) => `${v.agent}: ${v.worse}.`);
for (const c of comparisons) {
  const named = `${c.agent}, ${c.arm}, ${c.set === 'dev' ? 'development' : 'held-out'} tasks`;
  if (c.pass && reading(c.pass, true) === 'worse') regressions.push(`${named}: pass rate ${showChange(c.pass, 'pts')}.`);
  for (const m of MEASURES) if (c[m.key] && reading(c[m.key], false) === 'worse') regressions.push(`${named}: ${m.label} ${showChange(c[m.key])}.`);
}
lines.push('### Regressions', '', ...(regressions.length ? regressions.map((r) => `- ${r}`) : ['None found.']), '', '### Every comparison', '');
if (!comparisons.length) lines.push(`No tasks were scored on both ${label} and another arm with the same agent and task set.`);
for (const c of comparisons) {
  const parts = [];
  if (c.pass) parts.push(`pass rate ${showChange(c.pass, 'pts')}, ${reading(c.pass, true)}`);
  for (const m of MEASURES) if (c[m.key]) parts.push(`${m.label} ${showChange(c[m.key])}, ${reading(c[m.key], false)}`);
  const note = c.repeats < 5 ? ` Some tasks have fewer than 5 runs per arm (fewest ${c.repeats}), so the intervals are wide.` : '';
  lines.push(`- ${c.agent}, ${c.arm}, ${c.set === 'dev' ? 'development' : 'held-out'} tasks: ${parts.join('; ') || 'no figures'}.${note}`);
}
lines.push('');

if (leftOut.length) {
  lines.push('## Left out', '', 'These attempts count toward time and spend only. Fix the cause and run them again.', '');
  lines.push('| Agent | Arm | Task | Repeat | Why |', '|---|---|---|---:|---|');
  for (const r of leftOut) lines.push(`| ${r.agent} | ${r.arm} | ${r.task} | ${r.repeat} | ${String(r.invalid).replace(/\|/g, '/').replace(/\s+/g, ' ')} |`);
  lines.push('');
}

const text = lines.join('\n');
if (args.out) writeFileSync(String(args.out), text);
console.log(text);
