// Summarises one or more result folders from run.mjs as Markdown.
//
//   node evals/report.mjs evals/results/claude-baseline-* evals/results/claude-bundled-* [--out report.md]
//
// Pass rate is the share of runs that passed, in percent, so "15 points" means 15 percentage points.
// The spread is the lowest and highest pass rate of a single repeat (one run of every task).
// The bar (from the 1.3 plan): on each agent, Bundled is at least 15 points above Baseline. It is judged on the
// tasks that were not held out; the held-out tasks are reported apart and run once at the end.
// Runs that never started, or whose tools all failed, are left out of every rate and listed at the end.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { invalidReason, isDocsPath } from './lib/agents.mjs';
import { ARMS, parseArgs } from './lib/common.mjs';

const BAR = 15;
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
  r.docsOpened = [...(r.opened ?? []), ...(r.seen ?? [])].some(isDocsPath);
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
    docs: pct(rows.filter((r) => r.docsOpened).length, rows.length),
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
  lines.push('| Agent | Arm | Runs | Pass rate | Spread (per repeat) | vs Baseline | Read the docs | Median time (s) | Median tokens |');
  lines.push('|---|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const agent of agentsSeen) {
    const base = summarise(rows.filter((r) => r.agent === agent && r.arm === 'baseline'));
    for (const arm of ARMS) {
      const s = summarise(rows.filter((r) => r.agent === agent && r.arm === arm));
      if (!s.runs) continue;
      const delta = arm !== 'baseline' && base.runs ? s.rate - base.rate : null;
      lines.push(
        `| ${agent} | ${arm} | ${s.runs} | ${fmt(s.rate)}% | ${fmt(s.min)}–${fmt(s.max)}% | ${delta === null ? '–' : `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`} | ${fmt(s.docs)}% | ${fmt(s.seconds)} | ${s.tokens ?? '–'} |`,
      );
      if (set === 'dev' && arm === 'bundled' && delta !== null) verdicts.push({ agent, delta, met: delta >= BAR });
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

lines.push('## The bar', '');
const bars = verdicts.filter((v) => 'delta' in v);
if (!bars.length) lines.push('Not judged: these results do not hold both a Baseline and a Bundled run of the same agent on the development tasks.');
for (const v of bars) lines.push(`- ${v.agent}: Bundled is ${v.delta >= 0 ? '+' : ''}${v.delta.toFixed(1)} points over Baseline. The ${BAR}-point bar is ${v.met ? 'met' : 'not met'}.`);
for (const v of verdicts.filter((v) => v.worse)) lines.push(`- ${v.agent}: ${v.worse}.`);
const realAgents = agentsSeen.filter((a) => !['reference', 'noop'].includes(a));
if (bars.length && realAgents.length < 2) lines.push(`- The plan asks for the bar on Claude Code and on Codex CLI; these results hold ${realAgents.join(', ') || 'neither'}.`);
lines.push('');

if (leftOut.length) {
  lines.push('## Left out', '', 'These runs say nothing about the docs, so no rate above counts them. Fix the cause and run them again.', '');
  lines.push('| Agent | Arm | Task | Repeat | Why |', '|---|---|---|---:|---|');
  for (const r of leftOut) lines.push(`| ${r.agent} | ${r.arm} | ${r.task} | ${r.repeat} | ${String(r.invalid).replace(/\|/g, '/').replace(/\s+/g, ' ')} |`);
  lines.push('');
}

const text = lines.join('\n');
if (args.out) writeFileSync(String(args.out), text);
console.log(text);
