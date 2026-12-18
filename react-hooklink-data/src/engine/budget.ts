import { MemoryBudgetError } from './errors';

/**
 * One budget for everything derived from the files: positions, columns, sort and filter arrays, edits.
 * `reserve` is called before an allocation and throws before anything is allocated when it would not fit.
 * Caches register a `reclaim` function that frees the least recently used data when room is needed.
 */
export class MemoryBudget {
  readonly limit: number;
  private used = 0;
  private high = 0;
  private reclaimers: Array<(needed: number) => number> = [];

  constructor(limit = 256 * 1024 * 1024) {
    this.limit = limit;
  }

  get accounted() {
    return this.used;
  }
  get peak() {
    return this.high;
  }

  /** `reclaim(needed)` should free up to `needed` bytes (calling `release`) and return how many it freed. */
  onPressure(reclaim: (needed: number) => number) {
    this.reclaimers.push(reclaim);
    return () => {
      this.reclaimers = this.reclaimers.filter((r) => r !== reclaim);
    };
  }

  /** Whether `bytes` more would fit, without freeing anything. */
  fits(bytes: number) {
    return this.used + bytes <= this.limit;
  }

  reserve(bytes: number, what: string) {
    if (bytes < 0 || Number.isNaN(bytes)) throw new RangeError('cannot reserve a negative size');
    if (this.used + bytes > this.limit) {
      for (const reclaim of [...this.reclaimers]) {
        reclaim(this.used + bytes - this.limit);
        if (this.used + bytes <= this.limit) break;
      }
    }
    if (this.used + bytes > this.limit) {
      throw new MemoryBudgetError(
        `${what} needs ${format(bytes)} and only ${format(Math.max(0, this.limit - this.used))} of the ${format(this.limit)} memory budget is free`,
      );
    }
    this.used += bytes;
    if (this.used > this.high) this.high = this.used;
  }

  release(bytes: number) {
    this.used = Math.max(0, this.used - bytes);
  }
}

function format(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
