import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useThrottle } from './useThrottle';

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('useThrottle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('passes the first change on at once, then at most one per interval', () => {
    const { result, rerender } = renderHook(({ value }) => useThrottle(value, 100), {
      initialProps: { value: 1 },
    });

    rerender({ value: 2 });
    advance(1);
    expect(result.current).toBe(2);

    rerender({ value: 3 });
    advance(40);
    rerender({ value: 4 });
    expect(result.current).toBe(2);

    advance(70);
    expect(result.current).toBe(4);
  });

  it('drops a change that is undone before the interval ends', () => {
    const { result, rerender } = renderHook(({ value }) => useThrottle(value, 100), {
      initialProps: { value: 'a' },
    });
    rerender({ value: 'b' });
    advance(1);

    rerender({ value: 'c' });
    rerender({ value: 'b' });
    advance(200);

    expect(result.current).toBe('b');
  });
});
