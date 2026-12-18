import { describe, expect, it } from 'vitest';
import { isScaled, MAX_SPACER, rowAt, scrollRange, scrollToShow, scrollTopFor, spacerHeight, type Geometry } from './scale';

const g = (total: number, over: Partial<Geometry> = {}): Geometry => ({ total, rowHeight: 40, body: 400, header: 40, ...over });

describe('scrolling by pixels', () => {
  it('gives each row its own height when they fit', () => {
    expect(isScaled(g(1000))).toBe(false);
    expect(spacerHeight(g(1000))).toBe(1000 * 40 + 40);
    expect(scrollRange(g(1000))).toBe(1000 * 40 - 400);
  });

  it('finds the row and the part of it that is scrolled off', () => {
    expect(rowAt(0, g(1000))).toEqual({ first: 0, offset: 0 });
    expect(rowAt(95, g(1000))).toEqual({ first: 2, offset: 15 });
    expect(rowAt(-50, g(1000))).toEqual({ first: 0, offset: 0 });
  });

  it('at the bottom the last row is the last one on screen', () => {
    const bottom = scrollRange(g(1000));
    const { first, offset } = rowAt(bottom, g(1000));
    expect(first * 40 + offset).toBe(bottom);
    expect(first + 400 / 40).toBe(1000);
  });

  it('shows what there is when there are fewer rows than room', () => {
    expect(spacerHeight(g(3))).toBe(440);
    expect(rowAt(0, g(3))).toEqual({ first: 0, offset: 0 });
    expect(rowAt(999, g(0))).toEqual({ first: 0, offset: 0 });
  });
});

describe('scrolling by proportion', () => {
  const big = g(5_000_000);
  it('caps the scroll area under every browser limit', () => {
    expect(isScaled(big)).toBe(true);
    expect(spacerHeight(big)).toBeLessThanOrEqual(MAX_SPACER + 40);
    expect(isScaled(g(250_001))).toBe(true); // 10,000,000 / 40 rows is the most that gets its own pixels
    expect(isScaled(g(250_000))).toBe(false);
  });

  it('starts at the first row, ends at the last, and moves forward without skipping back', () => {
    expect(rowAt(0, big).first).toBe(0);
    const end = rowAt(scrollRange(big), big);
    expect(end.first).toBe(5_000_000 - 10);
    let before = -1;
    for (let top = 0; top <= scrollRange(big); top += 9973) {
      const { first } = rowAt(top, big);
      expect(first).toBeGreaterThanOrEqual(before);
      before = first;
    }
  });

  it('every row can be reached: the position of a row finds that row again, give or take what a pixel is worth', () => {
    const worth = Math.ceil(5_000_000 / scrollRange(big)); // rows to a pixel
    for (const row of [0, 1, 777, 123_456, 2_500_000, 4_999_989]) {
      const found = rowAt(scrollTopFor(row, big), big).first;
      expect(Math.abs(found - row)).toBeLessThanOrEqual(worth);
    }
  });
});

describe('keeping a row in view', () => {
  it('does nothing when it is already shown', () => {
    expect(scrollToShow(3, 0, g(1000))).toBeNull();
    expect(scrollToShow(9, 0, g(1000))).toBeNull();
  });
  it('scrolls the least that shows it', () => {
    expect(scrollToShow(10, 0, g(1000))).toBe(40); // row 10 becomes the last of ten shown
    expect(scrollToShow(2, 400, g(1000))).toBe(80);
    expect(scrollToShow(999, 0, g(1000))).toBe(scrollRange(g(1000)));
  });
});
