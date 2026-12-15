import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useIdle } from './useIdle';

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('useIdle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('turns true after a quiet spell and false again on activity', () => {
    const { result, unmount } = renderHook(() => useIdle(1000));

    advance(999);
    expect(result.current).toBe(false);
    advance(1);
    expect(result.current).toBe(true);

    act(() => void window.dispatchEvent(new Event('keydown')));
    expect(result.current).toBe(false);
    advance(1000);
    expect(result.current).toBe(true);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
