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
