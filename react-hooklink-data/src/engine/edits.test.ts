import { describe, expect, it } from 'vitest';
import { MemoryBudget } from './budget';
import { EditLog, type Change } from './edits';

const change = (row: number, column: number, before: string, after: string, original = true): Change => ({ row, column, before, after, beforeIsOriginal: original });

describe('the edit layer', () => {
  it('shows edited cells, undoes and redoes them, and returns to the file when undone fully', () => {
    const log = new EditLog(new MemoryBudget(1_000_000));
    log.apply([change(1, 0, 'a', 'b')]);
    log.apply([change(1, 0, 'b', 'c', false), change(2, 1, 'x', 'y')]);
    expect(log.get(1, 0)).toBe('c');
    expect(log.get(2, 1)).toBe('y');
    expect(log.count).toBe(2);
    expect(log.canUndo && !log.canRedo).toBe(true);

    expect(log.undo()).toHaveLength(2);
    expect(log.get(1, 0)).toBe('b');
    expect(log.get(2, 1)).toBeUndefined();
    expect(log.canRedo).toBe(true);
    log.undo();
    expect(log.get(1, 0)).toBeUndefined(); // back to what the file says
    expect(log.empty).toBe(true);
    expect(log.undo()).toBeNull();

    log.redo();
    log.redo();
    expect(log.get(1, 0)).toBe('c');
    expect(log.redo()).toBeNull();
  });

  it('a new edit after an undo throws away what could have been redone', () => {
    const log = new EditLog(new MemoryBudget(1_000_000));
    log.apply([change(0, 0, 'a', 'b')]);
    log.undo();
    log.apply([change(0, 0, 'a', 'z')]);
    expect(log.canRedo).toBe(false);
    expect(log.get(0, 0)).toBe('z');
  });

  it('keeps the budget exactly equal to what it holds, through every step, and gives it all back when cleared', () => {
    const budget = new MemoryBudget(10_000_000);
    const log = new EditLog(budget);
    log.apply([change(0, 0, 'aaaa', 'b'), change(0, 1, 'x', 'longer text here')]);
    expect(budget.accounted).toBe(log.bytes);
    log.apply([change(0, 0, 'b', 'a much longer replacement', false)]);
    expect(budget.accounted).toBe(log.bytes);
    log.undo();
    expect(budget.accounted).toBe(log.bytes);
    log.undo();
    expect(budget.accounted).toBe(log.bytes);
    log.redo();
    expect(budget.accounted).toBe(log.bytes);
    log.apply([change(5, 5, 'q', 'r'), change(5, 5, 'r', 's', false)]); // the same cell twice in one step
    expect(log.get(5, 5)).toBe('s');
    expect(budget.accounted).toBe(log.bytes);
    log.clear();
    expect(budget.accounted).toBe(0);
    expect(log.count).toBe(0);
  });

  it('refuses a step that does not fit, and changes nothing', () => {
    const budget = new MemoryBudget(600);
    const log = new EditLog(budget);
    log.apply([change(0, 0, 'a', 'b')]);
    const before = budget.accounted;
    expect(() => log.apply(Array.from({ length: 20 }, (_, i) => change(i + 1, 0, 'a', 'b')))).toThrow(/memory budget/);
    expect(budget.accounted).toBe(before);
    expect(log.count).toBe(1);
    expect(log.get(5, 0)).toBeUndefined();
  });

  it('forgets the oldest undo steps beyond its size cap, but keeps the edits', () => {
    const budget = new MemoryBudget(50_000_000);
    const log = new EditLog(budget, 20_000);
    for (let i = 0; i < 500; i++) log.apply([change(i, 0, 'old', 'x'.repeat(50))]);
    expect(log.count).toBe(500);
    expect(log.bytes).toBeLessThan(500 * 400);
    let undone = 0;
    while (log.undo()) undone++;
    expect(undone).toBeGreaterThan(10);
    expect(undone).toBeLessThan(500);
    expect(log.count).toBe(500 - undone);
    expect(() => log.apply([change(0, 0, 'a', 'b'.repeat(20_000), false)])).toThrow(/too many changes/);
  });

  it('holds 10,000 edits within the default budget and history cap', () => {
    const budget = new MemoryBudget(256 * 1024 * 1024);
    const log = new EditLog(budget);
    for (let i = 0; i < 10_000; i++) log.apply([change(i * 7, i % 12, 'value ' + i, 'edited value number ' + i)]);
    expect(log.count).toBe(10_000);
    expect(budget.accounted).toBe(log.bytes);
    expect(log.bytes).toBeLessThan(5 * 1024 * 1024);
    let undone = 0;
    while (log.undo()) undone++;
    expect(undone).toBe(10_000); // none forgotten
    expect(log.count).toBe(0);
  });
});
