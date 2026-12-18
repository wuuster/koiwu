import { describe, expect, it } from 'vitest';
import type { Column } from '@koiwu/react-hooklink-data';
import { slot, valueText } from './parts';

const col = (type: string, scale?: number) => ({ key: 'c', header: 'c', type, ...(scale === undefined ? {} : { scale }) }) as unknown as Column;

describe('the text of a chosen value', () => {
  it('rounds inward so a range keeps only what is inside it', () => {
    expect(valueText(col('integer'), 2.2, 'from')).toBe('3');
    expect(valueText(col('integer'), 7.9, 'to')).toBe('7');
    expect(valueText(col('decimal', 2), 1.234, 'from')).toBe('1.24');
    expect(valueText(col('decimal', 2), 1.239, 'to')).toBe('1.23');
    expect(valueText(col('decimal'), 1.5, 'to')).toBe('1.50');
    expect(valueText(col('date'), Date.UTC(2026, 4, 3), 'from')).toBe('2026-05-03');
    expect(valueText(col('number'), 0.1 + 0.2, 'from')).toBe('0.3');
    expect(valueText(undefined, 5, 'to')).toBe('5');
  });
  it('series colors repeat only after eight', () => {
    expect([slot(0), slot(7), slot(8)]).toEqual([1, 8, 1]);
  });
});
