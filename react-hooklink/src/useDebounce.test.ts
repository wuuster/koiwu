import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDebounce } from './useDebounce';

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('useDebounce', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('waits for the value to stop changing', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 100), {
      initialProps: { value: 'a' },
    });
    expect(result.current).toBe('a');

    rerender({ value: 'ab' });
    advance(60);
    rerender({ value: 'abc' });
    advance(60);
    expect(result.current).toBe('a');

    advance(40);
    expect(result.current).toBe('abc');
  });
});
