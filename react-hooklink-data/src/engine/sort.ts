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
 * Puts the row numbers `rows` (or 0..n-1) in the order of their ranks by counting how many hold each, with nothing
 * compared. Rows of one rank keep their order, and those ranked -1 come last in either direction.
 */
export function rankSort({ ranks, places }: { ranks: Int32Array; places: number }, n: number, rows: Uint32Array | null, desc: boolean, budget?: MemoryBudget): Uint32Array {
  const slot = (row: number) => {
    const rank = ranks[row]!;
    return rank < 0 ? places : desc ? places - 1 - rank : rank;
  };
  const next = new Uint32Array(places + 1);
  for (let i = 0; i < n; i++) next[slot(rows ? rows[i]! : i)]!++;
  for (let at = 0, before = 0; at <= places; at++) {
    const count = next[at]!;
    next[at] = before;
    before += count;
  }
  budget?.reserve(n * 4, 'a sort');
  const sorted = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const row = rows ? rows[i]! : i;
    sorted[next[slot(row)]!++] = row;
  }
  return sorted;
}

/**
 * Puts the row numbers `rows` (or 0..n-1) in the order of their numbers, a byte of each number at a time from the
 * least, with nothing compared. Equal numbers keep their order, and rows with none (NaN) come last in either direction.
 * It takes 16 bytes a row while it works, of which 4 are kept.
 */
export async function numberSort(keys: Float64Array, n: number, rows: Uint32Array | null, desc: boolean, options: SortOptions = {}): Promise<Uint32Array> {
  const { budget, signal, sliceMs } = options;
  budget?.reserve(n * 16, 'a sort');
  try {
    const low = new Uint32Array(n);
    const high = new Uint32Array(n);
    let from = new Uint32Array(n);
    let to = new Uint32Array(n);
    // the two halves of a double, the lower one first, as every processor a browser runs on stores them
    const number = new Float64Array(1);
    const halves = new Uint32Array(number.buffer);
    for (let i = 0; i < n; i++) {
      from[i] = i;
      number[0] = keys[rows ? rows[i]! : i]! + 0; // -0 is 0
      let lower = halves[0]!;
      let upper = halves[1]!;
      // bits that order as the numbers do: all of them flipped below zero, the sign bit alone otherwise
      if (upper >>> 31) {
        lower = ~lower;
        upper = ~upper;
      } else upper ^= 0x80000000;
      if (desc) {
        lower = ~lower;
        upper = ~upper;
      }
      const none = number[0] !== number[0];
      low[i] = none ? -1 : lower;
      high[i] = none ? -1 : upper;
    }
    const count = new Uint32Array(256);
    const slicer = new Slicer(signal, sliceMs);
    for (const half of [low, high]) {
      for (let shift = 0; shift < 32; shift += 8) {
        await slicer.tick();
        count.fill(0);
        for (let i = 0; i < n; i++) count[(half[i]! >>> shift) & 255]!++;
        if (count[(half[0]! >>> shift) & 255] === n) continue; // every row has the same byte here
        for (let at = 0, before = 0; at < 256; at++) {
          const size = count[at]!;
          count[at] = before;
          before += size;
        }
        for (let i = 0; i < n; i++) {
          const at = from[i]!;
          to[count[(half[at]! >>> shift) & 255]!++] = at;
        }
        [from, to] = [to, from];
      }
    }
    if (rows) for (let i = 0; i < n; i++) from[i] = rows[from[i]!]!;
    budget?.release(n * 12);
    return from;
  } catch (error) {
    budget?.release(n * 16);
    throw error;
  }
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
