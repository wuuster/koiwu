// A data source whose answers the test releases by hand: for order, cancel and swap behaviour that a real
// engine would answer too quickly to observe.
import { AbortError } from '../engine/errors';
import type { DataSource, EditResult, Query, Rows, Snapshot } from '../types';

export const snapshotOf = (over: Partial<Snapshot> = {}): Snapshot => ({
  status: 'opening',
  revision: 0,
  columns: [],
  rowCount: 0,
  progress: 0,
  files: [],
  issues: { items: [], counts: {}, capped: false },
  incomplete: false,
  error: null,
  memory: { used: 0, peak: 0, limit: 0 },
  edits: { count: 0, canUndo: false, canRedo: false },
  warnings: {},
  ...over,
});

interface Call {
  query: Query;
  offset: number;
  limit: number;
  signal: AbortSignal | undefined;
  resolve(rows: Rows): void;
  reject(error: Error): void;
}

export class FakeSource implements DataSource {
  readonly capabilities = { edit: true, export: false, aggregate: false, live: false };
  snapshot = snapshotOf();
  disposed = false;
  calls: Call[] = [];
  private listeners = new Set<() => void>();

  constructor(readonly name = 'fake') {}

  set(over: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...over };
    for (const l of [...this.listeners]) l();
  }
  ready(over: Partial<Snapshot> = {}) {
    this.set({ status: 'ready', revision: 1, progress: 1, ...over });
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  getSnapshot() {
    return this.snapshot;
  }
  getRows(query: Query, range: { offset: number; limit: number }, options: { signal?: AbortSignal } = {}) {
    return new Promise<Rows>((resolve, reject) => {
      const call: Call = { query, ...range, signal: options.signal, resolve, reject };
      options.signal?.addEventListener('abort', () => reject(new AbortError()), { once: true });
      this.calls.push(call);
    });
  }
  edit = {
    apply: async (): Promise<EditResult> => ({ revision: this.snapshot.revision, applied: 0 }),
    undo: async (): Promise<EditResult> => ({ revision: this.snapshot.revision, applied: 0 }),
    redo: async (): Promise<EditResult> => ({ revision: this.snapshot.revision, applied: 0 }),
  };
  dispose() {
    this.disposed = true;
    this.listeners.clear();
  }
}

export const rowsFor = (label: string, total = 1): Rows => ({
  revision: 1,
  total,
  offset: 0,
  columns: ['v'],
  rows: [{ row: 0, id: `0:${label}`, record: 1, file: 0, cells: [label] }],
});
