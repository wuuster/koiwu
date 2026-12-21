// Summarises one or more result folders from run.mjs as Markdown.
//
//   node evals/report.mjs evals/results/claude-baseline-* evals/results/claude-bundled-* [--out report.md]
//
// Pass rate is the share of runs that passed, in percent. The spread is the lowest and highest pass rate of a single
// repeat (one run of every task).
//
// The bar (set on 2026-12-21, in place of the plan's 15 points of pass rate, which the tasks cannot show because every
// arm passes them nearly always): on Claude Code, Bundled costs at least 15% less per task than Baseline, the 95%
// interval of that change lies wholly below zero, and no task area passes less often than on Baseline. "Per task" is
// the paired change in lib/stats.mjs: the geometric mean, over tasks, of the arm's mean cost divided by Baseline's.
// Turns and time are worked out the same way and reported, not judged; time varies too much between runs.
// It is judged on the tasks that were not held out; the held-out tasks are reported apart and run once at the end.
// Runs that never started, or whose tools all failed, are left out of every figure and listed at the end.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { invalidReason, readDocs } from './lib/agents.mjs';
import { ARMS, parseArgs } from './lib/common.mjs';
import { pairedChange } from './lib/stats.mjs';

const BAR = 15; // percent less cost per task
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
const leftOut = all.filter((r) => r.invalid);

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
const lines = ['# HookLink agent evals', ''];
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
      if (set === 'dev' && arm !== 'baseline') {
        for (const area of areas) {
          const b = summarise(rows.filter((r) => r.agent === agent && r.arm === 'baseline' && r.area === area));
          const a = summarise(mine.filter((r) => r.area === area));
          if (b.runs && a.runs && a.rate < b.rate) verdicts.push({ agent, worse: `${arm} is below baseline on ${area} (${fmt(a.rate)}% vs ${fmt(b.rate)}%)` });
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

// The paired change of each arm against Baseline, per agent, on the development tasks.
const MEASURES = [
  { key: 'cost', label: 'Cost', value: (r) => r.costUsd },
  { key: 'turns', label: 'Turns', value: (r) => r.turns },
  { key: 'time', label: 'Time', value: (r) => r.ms },
];
const dev = records.filter((r) => !r.heldOut);
const changes = [];
for (const agent of agentsSeen) {
  const baseRows = dev.filter((r) => r.agent === agent && r.arm === 'baseline');
  if (!baseRows.length) continue;
  for (const arm of ARMS.filter((a) => a !== 'baseline')) {
    const armRows = dev.filter((r) => r.agent === agent && r.arm === arm);
    if (!armRows.length) continue;
    const tasks = [...new Set(armRows.map((r) => r.task))].filter((t) => baseRows.some((r) => r.task === t));
    const row = { agent, arm };
    for (const m of MEASURES) {
      const values = (rows, task) => rows.filter((r) => r.task === task).map(m.value).filter((v) => typeof v === 'number');
      row[m.key] = pairedChange(tasks.map((task) => ({ task, arm: values(armRows, task), base: values(baseRows, task) })));
    }
    row.repeats = Math.min(...tasks.map((t) => armRows.filter((r) => r.task === t).length), ...tasks.map((t) => baseRows.filter((r) => r.task === t).length));
    changes.push(row);
  }
}
const signed = (x) => `${x >= 0 ? '+' : ''}${(100 * x).toFixed(1)}%`;
const showChange = (c) => (c ? `${signed(c.change)} (${signed(c.low)} to ${signed(c.high)})` : '–');

if (changes.length) {
  lines.push('## Change per task against Baseline (development tasks)', '');
  lines.push('Each figure is the geometric mean over tasks of the arm\'s mean divided by Baseline\'s, minus one, with its 95% bootstrap interval. Negative is less.', '');
  lines.push('| Agent | Arm | Tasks | Runs per task (fewest) | Cost | Turns | Time |', '|---|---|---:|---:|---:|---:|---:|');
  for (const c of changes) lines.push(`| ${c.agent} | ${c.arm} | ${c.cost?.tasks ?? c.turns?.tasks ?? '–'} | ${c.repeats} | ${showChange(c.cost)} | ${showChange(c.turns)} | ${showChange(c.time)} |`);
  lines.push('');
}

lines.push('## The bar', '');
lines.push(`Bundled costs at least ${BAR}% less per task than Baseline, the whole 95% interval is below zero, and no task area passes less often. Turns and time are reported above, not judged.`, '');
const judged = changes.filter((c) => c.arm === 'bundled');
if (!judged.length) lines.push('Not judged: these results do not hold both a Baseline and a Bundled run of the same agent on the development tasks.');
for (const c of judged) {
  const worse = verdicts.filter((v) => v.agent === c.agent && v.worse && v.worse.startsWith('bundled '));
  if (!c.cost) {
    lines.push(`- ${c.agent}: not judged, because its runs record no cost.`);
    continue;
  }
  const saving = c.cost.change <= -BAR / 100;
  const sure = c.cost.high < 0;
  const met = saving && sure && !worse.length;
  const why = [];
  if (!saving) why.push(`the saving is ${(-100 * c.cost.change).toFixed(1)}%, short of ${BAR}%`);
  if (!sure) why.push('the interval reaches zero, so the saving is not shown to be real');
  if (worse.length) why.push(`${worse.length} task area${worse.length === 1 ? '' : 's'} passed less often`);
  lines.push(`- ${c.agent}: Bundled's cost per task changes by ${showChange(c.cost)}. The bar is ${met ? 'met' : `not met: ${why.join('; ')}`}.`);
  if (c.repeats < 5) lines.push(`- ${c.agent}: some tasks have fewer than 5 runs per arm, so this is a preliminary reading; the plan's full pass has 5.`);
}
for (const c of changes.filter((c) => c.arm !== 'bundled' && c.cost)) lines.push(`- ${c.agent}: ${c.arm} is reported, not judged: its cost per task changes by ${showChange(c.cost)}.`);
for (const v of verdicts.filter((v) => v.worse)) lines.push(`- ${v.agent}: ${v.worse}.`);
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
