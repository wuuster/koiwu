import { describe, expect, it } from 'vitest';
import { MemoryBudget } from './budget';
import { numberSort, slicedSort } from './sort';
import { comparator, type ColumnData } from './values';
import { rng } from '../test-support/random';

describe('the sort of numbers, which compares nothing', () => {
  it('gives the same order as comparing: ties, both zeros, infinities, missing last, either way, all rows or some', async () => {
    const random = rng(29);
    const odd = [NaN, 0, -0, Infinity, -Infinity, Number.MIN_VALUE, -Number.MIN_VALUE, Number.MAX_VALUE, -Number.MAX_VALUE, 2 ** 53, -(2 ** 53), 0.1, -0.1, 1, -1, 255, 256, 65536];
    for (const n of [0, 1, 2, 7, 256, 257, 5000]) {
      for (const draw of [() => odd[Math.floor(random() * odd.length)]!, () => Math.floor(random() * 40) - 20, () => (random() - 0.5) * 10 ** Math.floor(random() * 30 - 15)]) {
        const keys = Float64Array.from({ length: n }, draw);
        const some = Uint32Array.from(Array.from({ length: n }, (_, i) => i).filter(() => random() < 0.5));
        for (const direction of ['asc', 'desc'] as const) {
          const compare = comparator({ kind: 'num', keys } as ColumnData, direction, 'locale');
          for (const rows of [null, some]) {
            const length = rows ? rows.length : n;
            const got = await numberSort(keys, length, rows, direction === 'desc');
            const want = await slicedSort(length, compare, {}, rows ?? undefined);
            expect(Array.from(got), `n=${n} ${direction} ${rows ? 'some' : 'all'}`).toEqual(Array.from(want));
          }
        }
      }
    }
  });

  it('keeps 4 bytes a row of the 16 it reserved, and all are given back when it is cancelled', async () => {
    const keys = Float64Array.from({ length: 300_000 }, (_, i) => (i * 7919) % 100003);
    const budget = new MemoryBudget(64 * 1024 * 1024);
    await numberSort(keys, keys.length, null, false, { budget });
    expect(budget.accounted).toBe(keys.length * 4);
    const controller = new AbortController();
    controller.abort();
    await expect(numberSort(keys, keys.length, null, false, { budget, signal: controller.signal, sliceMs: 0 })).rejects.toMatchObject({ code: 'aborted' });
    expect(budget.accounted).toBe(keys.length * 4);
  });
});

describe('the sliced stable sort', () => {
  it('gives the same order as a plain stable sort, for awkward sizes and run sizes', async () => {
    const random = rng(11);
    for (const n of [0, 1, 2, 3, 15, 16, 17, 255, 256, 257, 4095, 4097, 20011]) {
      const keys = Float64Array.from({ length: n }, () => Math.floor(random() * 50)); // many ties
      const expected = Array.from({ length: n }, (_, i) => i).sort((a, b) => keys[a]! - keys[b]! || a - b);
      for (const runSize of [4, 16, 4096]) {
        const got = await slicedSort(n, (a, b) => keys[a]! - keys[b]!, { runSize });
        expect(Array.from(got), `n=${n} run=${runSize}`).toEqual(expected);
      }
    }
  });

  it('sorts a given set of rows, and leaves the input alone', async () => {
    const keys = [5, 3, 9, 1, 7];
    const rows = Uint32Array.from([4, 0, 2]);
    const got = await slicedSort(3, (a, b) => keys[a]! - keys[b]!, { runSize: 2 }, rows);
    expect(Array.from(got)).toEqual([0, 4, 2]);
    expect(Array.from(rows)).toEqual([4, 0, 2]);
  });

  it('reports progress, ending at 1 when it had to merge', async () => {
    const seen: number[] = [];
    await slicedSort(100, (a, b) => b - a, { runSize: 4, onProgress: (f) => seen.push(f) });
    expect(seen.at(-1)).toBe(1);
    expect(seen.every((f, i) => i === 0 || f >= seen[i - 1]!)).toBe(true);
  });

  it('stops soon after being told to, and gives back what it reserved', async () => {
    const budget = new MemoryBudget(100 * 1024 * 1024);
    const controller = new AbortController();
    const n = 400_000;
    const keys = Float64Array.from({ length: n }, (_, i) => (i * 7919) % 100003);
    let abortedAt = 0;
    const promise = slicedSort(n, (a, b) => keys[a]! - keys[b]!, { signal: controller.signal, budget, sliceMs: 5 });
    setTimeout(() => {
      abortedAt = performance.now();
      controller.abort();
    }, 15);
    await expect(promise).rejects.toMatchObject({ code: 'aborted' });
    expect(performance.now() - abortedAt).toBeLessThan(250);
    expect(budget.accounted).toBe(0);
  });

  it('refuses before allocating when the two arrays would not fit', async () => {
    const budget = new MemoryBudget(1000);
    await expect(slicedSort(1000, () => 0, { budget })).rejects.toMatchObject({ code: 'memory' });
    expect(budget.accounted).toBe(0);
  });

  it('keeps only the result in the budget', async () => {
    const budget = new MemoryBudget(1_000_000);
    const result = await slicedSort(1000, (a, b) => b - a, { budget });
    expect(budget.accounted).toBe(result.byteLength);
    expect(budget.peak).toBe(result.byteLength * 2);
  });
});
