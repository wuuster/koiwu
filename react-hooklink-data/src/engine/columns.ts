// Built columns and views share an eviction policy. Each cache registers once for
// the life of its engine. Opening new files clears entries but keeps the policy.
import type { MemoryBudget } from './budget';

interface Entry<T> {
  data: T;
  bytes: number;
  pinned: boolean;
}

export class BudgetCache<K, T extends { bytes: number } | Uint32Array> {
  private readonly entries = new Map<K, Entry<T>>();

  constructor(private readonly budget: MemoryBudget, private readonly limit = Infinity) {
    budget.onPressure((needed) => {
      let freed = 0;
      for (const [key, entry] of this.entries) {
        if (entry.pinned) continue;
        this.drop(key);
        freed += entry.bytes;
        if (freed >= needed) break;
      }
      return freed;
    });
  }

  /** Map iteration starts at the oldest entry. Move hits to the back. */
  get(key: K) {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.data;
  }

  /** Builders have already charged the data to the budget. */
  set(key: K, data: T, pinned = false) {
    this.drop(key);
    const bytes = data instanceof Uint32Array ? data.byteLength : data.bytes;
    this.entries.set(key, { data, bytes, pinned });
    if (this.entries.size > this.limit) this.drop(this.entries.keys().next().value!);
  }

  drop(key: K) {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.budget.release(entry.bytes);
    this.entries.delete(key);
  }

  clear() {
    for (const key of this.entries.keys()) this.drop(key);
  }
}
