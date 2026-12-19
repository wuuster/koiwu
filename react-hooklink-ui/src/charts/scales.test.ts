import { describe, expect, it } from 'vitest';
import { arcPath, areaPath, clip, formatNumber, formatTime, linear, linePath, niceDomain, niceTicks, timeText, timeTicks } from './scales';

describe('scales and ticks', () => {
  it('maps both ways, and a flat domain does not divide by zero', () => {
    const s = linear(0, 10, 100, 200);
    expect([s(0), s(5), s(10), s.invert(150)]).toEqual([100, 150, 200, 5]);
    expect(Number.isFinite(linear(3, 3, 0, 100)(3))).toBe(true);
  });
  it('ticks are round numbers inside the range', () => {
    expect(niceTicks(0, 100, 5)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(0.13, 0.57, 4)).toEqual([0.2, 0.4]);
    expect(niceTicks(-50, 50, 4)).toContain(0);
    expect(niceTicks(5, 5)).toEqual([5]);
  });
  it('HL-103: ticks end for any numbers, however large, small or close together', () => {
    // 1e16 + 1 is 1e16 in a double: a loop that adds a step of 1 never gets anywhere
    expect(niceTicks(1e16, 1e16 + 4)).toEqual([1e16, 1e16 + 4]);
    expect(niceTicks(1e15, 1e15 + 4)).toEqual([1e15, 1e15 + 1, 1e15 + 2, 1e15 + 3, 1e15 + 4]);
    expect(niceTicks(0, 5e-324)).toEqual([0, 5e-324]);
    expect(niceTicks(-1e308, 1e308).length).toBeLessThanOrEqual(2);
    expect(niceTicks(1e308, 1.7e308).length).toBeLessThanOrEqual(10);
    for (const bad of [NaN, Infinity, -Infinity]) {
      expect(niceTicks(bad, 5)).toEqual([]);
      expect(niceTicks(0, bad)).toEqual([]);
      expect(timeTicks(bad, 5)).toEqual([]);
      expect(timeTicks(0, bad)).toEqual([]);
    }
    expect(niceDomain(1e16, 1e16 + 4, false)).toEqual([1e16, 1e16 + 4]);
    expect(niceDomain(-1e308, 1e308, false).every(Number.isFinite)).toBe(true);
    expect(niceDomain(NaN, 1, false).every(Number.isFinite)).toBe(true);
  });
  it('HL-103: ticks are in order, inside the range, and few, whatever the range is', () => {
    let seed = 5;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 4000; i++) {
      const exponent = Math.floor(random() * 640) - 320;
      const lo = (random() - 0.5) * 10 ** Math.min(308, exponent + 2);
      const hi = lo + random() * 10 ** Math.max(-323, Math.min(308, exponent - Math.floor(random() * 18)));
      const ticks = niceTicks(lo, hi, 2 + Math.floor(random() * 8));
      expect(ticks.length, `${lo} to ${hi}`).toBeLessThanOrEqual(102);
      for (let k = 1; k < ticks.length; k++) expect(ticks[k]!, `${lo} to ${hi}`).toBeGreaterThan(ticks[k - 1]!);
      for (const t of ticks) expect(Number.isFinite(t)).toBe(true);
      if (ticks.length > 0 && hi > lo) {
        const slack = (hi - lo) * 1e-6;
        expect(ticks[0]!).toBeGreaterThanOrEqual(lo - slack);
        expect(ticks[ticks.length - 1]!).toBeLessThanOrEqual(hi + slack);
      }
    }
  });
  it('a bar axis includes zero and is rounded outward', () => {
    expect(niceDomain(12, 87, true)).toEqual([0, 100]);
    expect(niceDomain(-5, 87, true)[0]).toBeLessThan(0);
    expect(niceDomain(52, 87, false)[0]).toBeGreaterThan(0);
    expect(niceDomain(4, 4, false)).toEqual([3, 5]);
  });
  it('time ticks fall on the calendar', () => {
    const lo = Date.UTC(2026, 0, 3, 5);
    const days = timeTicks(lo, Date.UTC(2026, 0, 31));
    expect(days.every((t) => t % 86_400_000 === 0)).toBe(true);
    const months = timeTicks(Date.UTC(2026, 0, 15), Date.UTC(2026, 11, 20), 6);
    expect(months.every((t) => new Date(t).getUTCDate() === 1)).toBe(true);
    expect(months.length).toBeGreaterThan(2);
    const years = timeTicks(Date.UTC(2020, 5, 1), Date.UTC(2029, 5, 1));
    expect(years.every((t) => new Date(t).getUTCMonth() === 0 && new Date(t).getUTCDate() === 1)).toBe(true);
    const hours = timeTicks(0, 6 * 3_600_000);
    expect(hours.length).toBeGreaterThan(2);
  });
  it('formats numbers and times as short as the range allows, and in full on request', () => {
    expect(formatNumber(1234)).toBe('1,234');
    expect(formatNumber(1_250_000)).toBe('1.25M');
    expect(formatNumber(1_250_000, true)).toBe('1,250,000');
    expect(formatNumber(NaN)).toBe('');
    const y = Date.UTC(2026, 2, 5, 14, 30);
    expect(formatTime(y, 10 * 365 * 86_400_000)).toBe('2026');
    expect(formatTime(y, 200 * 86_400_000)).toBe('Mar 2026');
    expect(formatTime(y, 10 * 86_400_000)).toBe('Mar 5');
    expect(formatTime(y, 3_600_000)).toBe('14:30');
    expect(formatTime(y, 3_600_000, true)).toContain('14:30');
    expect(formatTime(y, 10 * 86_400_000, true)).toBe('Mar 5, 2026');
    expect(formatTime(NaN, 1)).toBe('');
  });
  it('writes dates for filters, and clips long labels', () => {
    expect(timeText(Date.UTC(2026, 2, 5))).toBe('2026-03-05');
    expect(timeText(Date.UTC(2026, 2, 5, 14, 30))).toBe('2026-03-05T14:30:00Z');
    expect(clip('abcdefghij', 6)).toBe('abcde…');
    expect(clip('abc', 6)).toBe('abc');
  });
});

describe('HL-103 (sweep): a scale over numbers whose distance does not fit in a number', () => {
  it('maps the middle to the middle, the ends to the ends, and back', () => {
    for (const [d0, d1] of [[-1e308, 1e308], [-Number.MAX_VALUE, Number.MAX_VALUE], [-1.7e308, 5], [5e-324, 1e-323]] as const) {
      const scale = linear(d0, d1, 10, 110);
      const where = `${d0} to ${d1}`;
      expect(scale(d0), where).toBeCloseTo(10, 6);
      expect(scale(d1), where).toBeCloseTo(110, 6);
      for (const t of [0.25, 0.5, 0.75]) {
        const v = d0 / 2 + d1 / 2 + (t - 0.5) * (d1 / 2 - d0 / 2) * 2;
        if (!(d1 - d0 < 1e-300)) expect(scale(v), where).toBeCloseTo(10 + 100 * t, 3);
        expect(Number.isFinite(scale.invert(10 + 100 * t)), where).toBe(true);
      }
    }
  });
});

describe('paths', () => {
  const sx = (v: number) => v;
  const sy = (v: number) => 100 - v;
  it('a line lifts the pen at a gap, an area closes each run', () => {
    const pts = [{ x: 0, y: 1 }, { x: 1, y: 2 }, { x: 2, y: null }, { x: 3, y: 4 }];
    expect(linePath(pts, sx, sy)).toBe('M0 99L1 98M3 96');
    expect(areaPath(pts, sx, sy, 100)).toBe('M0 100L0 99L1 98L1 100ZM3 100L3 96L3 100Z');
    expect(linePath([], sx, sy)).toBe('');
  });
  it('an arc is a closed ring slice, and a whole circle still draws', () => {
    expect(arcPath(50, 50, 40, 20, 0, Math.PI / 2)).toMatch(/^M50 10A40 40 0 0 1 90 50L70 50A20 20 0 0 0 50 30Z$/);
    expect(arcPath(50, 50, 40, 20, 0, Math.PI * 2)).toContain('A40 40 0 1 1');
  });
});

describe('round 4: HL-113, HL-121', () => {
  it('HL-113: ticks end, in order and inside the range, up to and across 2^53', () => {
    const top = 2 ** 53;
    for (const [lo, hi] of [[top - 5, top], [top - 100, top], [top - 1, top + 2], [top, top + 10], [top - 3, top - 1]] as const) {
      const ticks = niceTicks(lo, hi, 5);
      expect(ticks.length).toBeGreaterThan(0);
      expect(ticks.length).toBeLessThanOrEqual(101);
      for (let i = 1; i < ticks.length; i++) expect(ticks[i]).toBeGreaterThan(ticks[i - 1]!);
      for (const t of ticks) {
        expect(t).toBeGreaterThanOrEqual(lo);
        expect(t).toBeLessThanOrEqual(hi);
      }
    }
    expect(niceTicks(top - 5, top, 5)).toEqual([top - 5, top]);
    expect(niceTicks(top - 40, top - 1, 5)).toEqual([top - 32, top - 22, top - 12, top - 2]);
  });

  it('HL-113 (sweep): a time axis ends too when the numbers are too far from zero for its step to change them', () => {
    expect(timeTicks(1e300, 1e300 * 1.0000001).length).toBeLessThanOrEqual(1000);
    expect(timeTicks(Number.MAX_VALUE / 2, Number.MAX_VALUE).length).toBeLessThanOrEqual(1000);
    expect(timeTicks(0, 3 * 3_600_000)).toEqual([0, 3_600_000, 7_200_000, 10_800_000]);
  });

  it('HL-121: a domain that would round past the biggest number stays inside the numbers', () => {
    for (const [lo, hi, zero] of [[0, Number.MAX_VALUE, true], [-Number.MAX_VALUE, Number.MAX_VALUE, false], [0, Number.MAX_VALUE, false], [1, Number.MAX_VALUE * 0.9, true]] as const) {
      const [a, b] = niceDomain(lo, hi, zero);
      expect(Number.isFinite(a)).toBe(true);
      expect(Number.isFinite(b)).toBe(true);
      expect(a).toBeLessThanOrEqual(zero ? Math.min(0, lo) : lo);
      expect(b).toBeGreaterThanOrEqual(hi);
    }
    expect(niceDomain(0, 97, true)).toEqual([0, 100]);
  });
});
