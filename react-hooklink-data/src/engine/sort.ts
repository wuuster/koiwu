// A stable merge sort that works in slices, so a cancel message is read within about one slice and the page
// stays responsive. The built-in sort cannot be interrupted. Sorting produces row numbers; the data never moves.
import type { MemoryBudget } from './budget';
import { Slicer } from './bytes';

export interface SortOptions {
  signal?: AbortSignal;
  budget?: MemoryBudget;
  sliceMs?: number;
  /** Rows sorted with the built-in sort before merging. */
  runSize?: number;
  onProgress?: (fraction: number) => void;
}

/**
 * Returns the row numbers `rows` (or 0..n-1) in sorted order. `compare(a, b)` compares two row numbers; ties keep
 * their original order, so the sort is stable. The merge needs a second array: both are reserved from the budget
 * before they are allocated, and the one not returned is given back.
 */
export async function slicedSort(n: number, compare: (a: number, b: number) => number, options: SortOptions = {}, rows?: Uint32Array): Promise<Uint32Array> {
  const { budget, runSize = 4096, onProgress } = options;
  const bytes = n * 4;
  budget?.reserve(bytes * 2, 'a sort');
  let from: Uint32Array;
  let to: Uint32Array;
  try {
    from = rows ? rows.slice() : new Uint32Array(n);
    to = new Uint32Array(n);
  } catch (error) {
    budget?.release(bytes * 2);
    throw error;
  }
  if (!rows) for (let i = 0; i < n; i++) from[i] = i;
  const ordered = (x: number, y: number) => compare(x, y) || x - y;
  const slicer = new Slicer(options.signal, options.sliceMs);

  try {
    const passes = Math.max(1, Math.ceil(Math.log2(Math.max(2, n / runSize))));
    for (let lo = 0; lo < n; lo += runSize) {
      from.subarray(lo, Math.min(n, lo + runSize)).sort(ordered);
      await slicer.tick();
    }
    let pass = 0;
    for (let width = runSize; width < n; width *= 2) {
      for (let lo = 0; lo < n; lo += 2 * width) {
        const mid = Math.min(n, lo + width);
        const hi = Math.min(n, lo + 2 * width);
        let i = lo;
        let j = mid;
        let k = lo;
        while (i < mid && j < hi) {
          for (let steps = 0; steps < 2048 && i < mid && j < hi; steps++) {
            if (ordered(from[i]!, from[j]!) <= 0) to[k++] = from[i++]!;
            else to[k++] = from[j++]!;
          }
          await slicer.tick();
        }
        if (i < mid) to.set(from.subarray(i, mid), k);
        else if (j < hi) to.set(from.subarray(j, hi), k);
      }
      [from, to] = [to, from];
      onProgress?.(Math.min(1, ++pass / passes));
    }
  } catch (error) {
    budget?.release(bytes * 2);
    throw error;
  }
  budget?.release(bytes); // the spare array is garbage now; `from` is what the caller keeps
  return from;
}
