// Summarises default-reach runs (evals/reach.mjs): for each arm, how many runs used Hooklink at all, how many used
// an export that fits the task, how many did that and still type check, how many opened the bundled docs, and what
// a run cost. There is no bar: the numbers
// are where they are, reported to compare with the next measure.
//
//   node evals/reach-report.mjs evals/results/reach-claude-*            Markdown to stdout
//   node evals/reach-report.mjs evals/results/reach-claude-* --json
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** A 95% Wilson interval for `k` of `n`, as fractions. */
export function wilson(k, n, z = 1.96) {
  if (n === 0) return { low: 0, high: 0 };
  const p = k / n;
  const d = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / d;
  const spread = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { low: Math.max(0, centre - spread), high: Math.min(1, centre + spread) };
}

const pct = (x) => `${Math.round(x * 100)}%`;
const share = (k, n) => {
  const { low, high } = wilson(k, n);
  return `${k} of ${n} (${pct(n ? k / n : 0)}, ${pct(low)} to ${pct(high)})`;
};

/** The summary, by arm and by task, of a list of run records. */
export function summarise(records) {
  const valid = records.filter((r) => !r.invalid);
  const ORDER = ['installed', 'pointer', 'plugin', 'mcp'];
  const arms = [...new Set(valid.map((r) => r.arm))].sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
  const tasks = [...new Set(valid.map((r) => r.task))].sort();
  const byArm = arms.map((arm) => {
    const runs = valid.filter((r) => r.arm === arm);
    const costs = runs.map((r) => r.costUsd).filter((c) => typeof c === 'number');
    return {
      arm,
      runs: runs.length,
      used: runs.filter((r) => r.used).length,
      fits: runs.filter((r) => r.fits).length,
      typed: runs.filter((r) => r.fits && r.typechecks).length,
      docsRead: runs.filter((r) => r.docsRead).length,
      mcpRuns: runs.filter((r) => r.mcpCalls > 0).length,
      costUsd: costs.reduce((a, b) => a + b, 0),
      meanCostUsd: costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : null,
    };
  });
  const byTask = tasks.map((task) => ({
    task,
    arms: Object.fromEntries(arms.map((arm) => {
      const runs = valid.filter((r) => r.task === task && r.arm === arm);
      return [arm, { runs: runs.length, used: runs.filter((r) => r.used).length, fits: runs.filter((r) => r.fits).length }];
    })),
  }));
  const exportsUsed = {};
  for (const r of valid) for (const name of r.exports ?? []) exportsUsed[name] = (exportsUsed[name] ?? 0) + 1;
  return { arms: byArm, tasks: byTask, exportsUsed, leftOut: records.length - valid.length };
}

export function formatReach(summary) {
  const lines = ['# Default reach', '', 'How often the agent used Hooklink when it was installed but not mentioned. Ranges are 95% intervals.', ''];
  lines.push('| Arm | Used Hooklink | Used an export that fits | Fits and type checks | Opened the docs | Used the MCP server | Cost |', '|---|---|---|---|---|---|---|');
  for (const a of summary.arms) {
    const cost = a.meanCostUsd === null ? 'n/a' : `$${a.costUsd.toFixed(2)} ($${a.meanCostUsd.toFixed(2)} a run)`;
    lines.push(`| ${a.arm} | ${share(a.used, a.runs)} | ${share(a.fits, a.runs)} | ${share(a.typed, a.runs)} | ${a.docsRead} | ${a.mcpRuns} | ${cost} |`);
  }
  const arms = summary.arms.map((a) => a.arm);
  lines.push('', '## By task', '', 'Runs that used an export that fits, out of the runs.', '', `| Task | ${arms.join(' | ')} |`, `|---|${arms.map(() => '---|').join('')}`);
  for (const t of summary.tasks) lines.push(`| ${t.task} | ${arms.map((arm) => `${t.arms[arm].fits} of ${t.arms[arm].runs}`).join(' | ')} |`);
  const used = Object.entries(summary.exportsUsed).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (used.length) lines.push('', `Exports used, by runs: ${used.map(([name, n]) => `${name} ${n}`).join(', ')}.`);
  lines.push('', 'Type checking is not proof that the job is done: no run here is tested for behaviour.');
  if (summary.leftOut) lines.push('', `${summary.leftOut} run${summary.leftOut === 1 ? '' : 's'} left out (never started, or every tool call failed).`);
  return lines.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  const folders = args.filter((a) => !a.startsWith('--'));
  if (!folders.length) {
    console.error('Usage: node evals/reach-report.mjs <results folder>... [--json]');
    process.exit(2);
  }
  const records = folders.flatMap((folder) => {
    const file = join(resolve(folder), 'results.jsonl');
    return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [];
  });
  const summary = summarise(records);
  console.log(args.includes('--json') ? JSON.stringify(summary, null, 2) : formatReach(summary));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
