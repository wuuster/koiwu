// The edit layer. The file is never changed: edits sit on top, per cell, and undo and redo walk a history that is
// capped by size. Every change is reserved from the memory budget before it is applied, so it is all or nothing.
import type { MemoryBudget } from './budget';
import { DataError } from './errors';

export interface Change {
  row: number;
  column: number;
  before: string;
  after: string;
  /** `before` is what the file says, so undoing this edit removes the cell from the layer. */
  beforeIsOriginal: boolean;
}

interface Batch {
  changes: Change[];
  bytes: number;
}

const CELL_OVERHEAD = 72;
const CHANGE_OVERHEAD = 96;
const cellBytes = (text: string) => text.length * 2 + CELL_OVERHEAD;
const changeBytes = (c: Change) => (c.before.length + c.after.length) * 2 + CHANGE_OVERHEAD;

interface Set {
  row: number;
  column: number;
  text: string;
  /** Remove the cell from the layer: it goes back to what the file says. */
  original: boolean;
}

export class EditLog {
  private readonly cells = new Map<number, Map<number, string>>();
  private undoStack: Batch[] = [];
  private redoStack: Batch[] = [];
  private cellCount = 0;
  private overlayBytes = 0;
  private historyBytes = 0;
  /** What this log has reserved from the budget. Kept equal to what it holds. */
  private accounted = 0;

  constructor(
    private readonly budget: MemoryBudget,
    private readonly historyLimit = 32 * 1024 * 1024,
  ) {}

  get count() {
    return this.cellCount;
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }
  get empty() {
    return this.cells.size === 0;
  }
  get bytes() {
    return this.overlayBytes + this.historyBytes;
  }

  get(row: number, column: number): string | undefined {
    return this.cells.get(row)?.get(column);
  }
  rowCells(row: number): Map<number, string> | undefined {
    return this.cells.get(row);
  }
  has(row: number) {
    return this.cells.has(row);
  }

  /** How many bytes the overlay would grow or shrink by if these were set, one after another. */
  private overlayDelta(sets: Set[]) {
    const sim = new Map<string, string | undefined>();
    let delta = 0;
    for (const { row, column, text, original } of sets) {
      const slot = `${row}:${column}`;
      const existing = sim.has(slot) ? sim.get(slot) : this.get(row, column);
      const next = original ? undefined : text;
      if (existing === undefined && next !== undefined) delta += cellBytes(next);
      else if (existing !== undefined && next === undefined) delta -= cellBytes(existing);
      else if (existing !== undefined && next !== undefined) delta += (next.length - existing.length) * 2;
      sim.set(slot, next);
    }
    return delta;
  }

  private setCell({ row, column, text, original }: Set) {
    let cells = this.cells.get(row);
    const existing = cells?.get(column);
    if (original) {
      if (existing === undefined) return;
      cells!.delete(column);
      if (cells!.size === 0) this.cells.delete(row);
      this.cellCount--;
      this.overlayBytes -= cellBytes(existing);
      return;
    }
    if (!cells) this.cells.set(row, (cells = new Map()));
    if (existing === undefined) {
      this.cellCount++;
      this.overlayBytes += cellBytes(text);
    } else this.overlayBytes += (text.length - existing.length) * 2;
    cells.set(column, text);
  }

  /** Reserves room for a step, changes the layer, then gives back whatever turned out not to be needed. */
  private run(sets: Set[], historyDelta: number, change: () => void) {
    const growth = this.overlayDelta(sets) + historyDelta;
    if (growth > 0) {
      this.budget.reserve(growth, 'the edits');
      this.accounted += growth;
    }
    change();
    const target = this.overlayBytes + this.historyBytes;
    if (this.accounted > target) this.budget.release(this.accounted - target);
    this.accounted = target;
  }

  /** Applies a batch as one undoable step. Throws, having changed nothing, if it does not fit. */
  apply(changes: Change[]) {
    if (changes.length === 0) return;
    const bytes = changes.reduce((sum, c) => sum + changeBytes(c), 0);
    if (bytes > this.historyLimit) throw new DataError('invalid-edit', 'too many changes at once to keep undo history for');
    const sets = changes.map((c) => ({ row: c.row, column: c.column, text: c.after, original: false }));
    this.run(sets, bytes - this.redoBytes(), () => {
      for (const set of sets) this.setCell(set);
      this.undoStack.push({ changes, bytes });
      this.historyBytes += bytes;
      for (const batch of this.redoStack) this.historyBytes -= batch.bytes;
      this.redoStack = [];
      this.trim();
    });
  }

  private redoBytes() {
    return this.redoStack.reduce((sum, b) => sum + b.bytes, 0);
  }

  /** Forgets the oldest steps, so the history stays within its size. The edits themselves stay. */
  private trim() {
    while (this.historyBytes > this.historyLimit && this.undoStack.length > 1) {
      this.historyBytes -= this.undoStack.shift()!.bytes;
    }
  }

  /** The changes that were undone (as the opposite changes), or null when there is nothing to undo. */
  undo(): Change[] | null {
    const batch = this.undoStack[this.undoStack.length - 1];
    if (!batch) return null;
    const reversed = batch.changes.slice().reverse();
    const sets = reversed.map((c) => ({ row: c.row, column: c.column, text: c.before, original: c.beforeIsOriginal }));
    this.run(sets, 0, () => {
      for (const set of sets) this.setCell(set);
      this.undoStack.pop();
      this.redoStack.push(batch);
    });
    return reversed.map((c) => ({ ...c, before: c.after, after: c.before, beforeIsOriginal: false }));
  }

  redo(): Change[] | null {
    const batch = this.redoStack[this.redoStack.length - 1];
    if (!batch) return null;
    const sets = batch.changes.map((c) => ({ row: c.row, column: c.column, text: c.after, original: false }));
    this.run(sets, 0, () => {
      for (const set of sets) this.setCell(set);
      this.redoStack.pop();
      this.undoStack.push(batch);
    });
    return batch.changes;
  }

  clear() {
    this.budget.release(this.accounted);
    this.accounted = 0;
    this.cells.clear();
    this.undoStack = [];
    this.redoStack = [];
    this.cellCount = 0;
    this.overlayBytes = 0;
    this.historyBytes = 0;
  }
}
