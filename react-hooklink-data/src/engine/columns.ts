// Built columns, kept while there is room. The least recently used ones are dropped when the budget needs space,
// except pinned ones. A dropped column is simply built again the next time it is wanted.
import type { MemoryBudget } from './budget';
import type { ColumnData } from './values';

interface Entry {
  data: ColumnData;
  used: number;
  pinned: boolean;
}

export class ColumnCache {
  private readonly entries = new Map<number, Entry>();
  private tick = 0;
  private readonly off: () => void;

  constructor(private readonly budget: MemoryBudget) {
    this.off = budget.onPressure((needed) => this.reclaim(needed));
  }

  get(column: number): ColumnData | undefined {
    const entry = this.entries.get(column);
    if (!entry) return undefined;
    entry.used = ++this.tick;
    return entry.data;
  }

  /** The data's bytes are already counted by the budget (the builder reserved them). */
  set(column: number, data: ColumnData, pinned = false) {
    this.drop(column);
    this.entries.set(column, { data, used: ++this.tick, pinned });
  }

  drop(column: number) {
    const entry = this.entries.get(column);
    if (!entry) return;
    this.budget.release(entry.data.bytes);
    this.entries.delete(column);
  }

  has(column: number) {
    return this.entries.has(column);
  }

  get size() {
    return this.entries.size;
  }

  private reclaim(needed: number): number {
    let freed = 0;
    const order = [...this.entries].filter(([, e]) => !e.pinned).sort((a, b) => a[1].used - b[1].used);
    for (const [column, entry] of order) {
      if (freed >= needed) break;
      freed += entry.data.bytes;
      this.drop(column);
    }
    return freed;
  }

  clear() {
    for (const column of [...this.entries.keys()]) this.drop(column);
    this.off();
  }
}
