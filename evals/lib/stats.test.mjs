import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pairedChange, pairedDifference, reading, stillLeftOut } from './stats.mjs';

test('a steady 20% saving on every task gives -20% with a tight interval', () => {
  const pairs = Array.from({ length: 12 }, (_, i) => ({ task: `t${i}`, base: [1 + i, 1 + i, 1 + i], arm: [0.8 * (1 + i), 0.8 * (1 + i), 0.8 * (1 + i)] }));
  const r = pairedChange(pairs);
  assert.equal(r.tasks, 12);
  assert.ok(Math.abs(r.change + 0.2) < 1e-9);
  assert.ok(Math.abs(r.low + 0.2) < 1e-9 && Math.abs(r.high + 0.2) < 1e-9);
});

test('tasks are weighted equally, whatever they cost', () => {
  const r = pairedChange([
    { task: 'cheap', base: [1], arm: [0.5] },
    { task: 'dear', base: [100], arm: [200] },
  ]);
  assert.ok(Math.abs(r.change) < 1e-9);
});

test('noisy runs widen the interval, and the same input gives the same interval', () => {
  const pairs = Array.from({ length: 10 }, (_, i) => ({ task: `t${i}`, base: [1, 1.4, 0.7], arm: [0.9, 1.3, 0.6 + i / 50] }));
  const a = pairedChange(pairs);
  const b = pairedChange(pairs);
  assert.deepEqual(a, b);
  assert.ok(a.low < a.change && a.change < a.high);
});

test('tasks missing a side, or with no positive measure, are skipped', () => {
  assert.equal(pairedChange([{ task: 'x', base: [], arm: [1] }]), null);
  assert.equal(pairedChange([{ task: 'x', base: [0], arm: [1] }]), null);
});

test('pass rates are compared task by task, in points, and read against noise', () => {
  const same = pairedDifference([{ task: 'a', base: [1, 1], arm: [1, 1] }, { task: 'b', base: [1, 1], arm: [1, 1] }]);
  assert.deepEqual(same, { tasks: 2, difference: 0, low: 0, high: 0 });
  assert.equal(reading(same, true), 'no clear change');
  const up = pairedDifference(Array.from({ length: 10 }, (_, i) => ({ task: `t${i}`, base: [0, 0, 0], arm: [1, 1, 1] })));
  assert.equal(up.difference, 1);
  assert.equal(reading(up, true), 'improved');
  assert.equal(reading({ low: -0.2, high: -0.05 }, false), 'improved');
  assert.equal(reading({ low: 0.02, high: 0.3 }, false), 'worse');
  assert.equal(reading({ low: -0.1, high: 0.05 }, false), 'no clear change');
});

test('a left-out run that was run again later is no longer listed', () => {
  const a = { agent: 'claude', arm: 'bundled', task: 't1', repeat: 3 };
  const b = { agent: 'claude', arm: 'bundled', task: 't1', repeat: 4 };
  const rerun = { ...a, pass: true };
  const otherArm = { ...a, arm: 'pointer', pass: true };
  assert.deepEqual(stillLeftOut([a, b], [rerun, otherArm]), [b]);
  assert.deepEqual(stillLeftOut([a], []), [a]);
});
