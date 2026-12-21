// The paired comparison behind the cost bar: how much one arm changes a measure (cost, turns, time) against Baseline.
//
// For each task that both arms ran, take the arm's mean over its runs and divide by Baseline's mean. The change is the
// geometric mean of those ratios across tasks, minus one, so -0.2 means 20% less per task. Each task counts the same
// however much it costs, and a cheap task halving counts as much as a dear one halving.
//
// The 95% interval comes from a bootstrap: draw the tasks again with replacement, and within each drawn task draw each
// arm's runs again with replacement, then recompute the change; the interval is the 2.5th to 97.5th percentile of those.
// That covers both kinds of noise: which tasks were in the set, and how much a task's runs vary. The draws are seeded,
// so the same results give the same interval every time.

/** A small seeded random number generator (mulberry32), so a report can be reproduced. */
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const percentile = (sorted, q) => {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo);
};

/**
 * pairs: [{ task, arm: number[], base: number[] }], each list the measure on that task's runs (positive numbers).
 * Returns { tasks, change, low, high } or null when no task has runs on both sides.
 */
export function pairedChange(pairs, { draws = 4000, seed = 1 } = {}) {
  const usable = pairs.filter((p) => p.arm.length && p.base.length && p.arm.every((x) => x > 0) && p.base.every((x) => x > 0));
  if (!usable.length) return null;
  const change = (set) => Math.exp(mean(set.map((p) => Math.log(mean(p.arm) / mean(p.base))))) - 1;
  const random = seeded(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const resample = (list) => list.map(() => pick(list));
  const changes = [];
  for (let i = 0; i < draws; i++) {
    changes.push(change(resample(usable).map((p) => ({ arm: resample(p.arm), base: resample(p.base) }))));
  }
  changes.sort((a, b) => a - b);
  return { tasks: usable.length, change: change(usable), low: percentile(changes, 0.025), high: percentile(changes, 0.975) };
}

/**
 * The paired difference in a rate, such as pass rate: for each task, the arm's share minus Baseline's, averaged over
 * tasks, with the same bootstrap. pairs as for pairedChange, with values of 0 or 1 (or any number). Returns
 * { tasks, difference, low, high } as fractions (0.1 is 10 points), or null when no task has runs on both sides.
 */
export function pairedDifference(pairs, { draws = 4000, seed = 1 } = {}) {
  const usable = pairs.filter((p) => p.arm.length && p.base.length);
  if (!usable.length) return null;
  const difference = (set) => mean(set.map((p) => mean(p.arm) - mean(p.base)));
  const random = seeded(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const resample = (list) => list.map(() => pick(list));
  const differences = [];
  for (let i = 0; i < draws; i++) differences.push(difference(resample(usable).map((p) => ({ arm: resample(p.arm), base: resample(p.base) }))));
  differences.sort((a, b) => a - b);
  return { tasks: usable.length, difference: difference(usable), low: percentile(differences, 0.025), high: percentile(differences, 0.975) };
}

/**
 * How a change reads: 'better' or 'worse' when its whole 95% interval is on one side of zero, 'no change' when every
 * draw was zero, and 'within noise' otherwise. higherIsBetter is true for pass rate and false for cost, turns and time.
 */
export function reading({ low, high }, higherIsBetter) {
  if (low === 0 && high === 0) return 'no change';
  if (low > 0) return higherIsBetter ? 'better' : 'worse';
  if (high < 0) return higherIsBetter ? 'worse' : 'better';
  return 'within noise';
}

/**
 * The left-out runs that were not run again later: a run counts as rerun when a counted record has the same agent, arm,
 * task and repeat number, as happens when a pass stopped by a usage limit is repeated with --first-repeat.
 */
export function stillLeftOut(leftOut, records) {
  const key = (r) => `${r.agent}|${r.arm}|${r.task}|${r.repeat}`;
  const done = new Set(records.map(key));
  return leftOut.filter((r) => !done.has(key(r)));
}
