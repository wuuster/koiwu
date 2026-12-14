import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTimeout } from './useTimeout';

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('useTimeout', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('runs once after the delay', () => {
    const callback = vi.fn<() => void>();
    renderHook(() => useTimeout(callback, 100));

    advance(99);
    expect(callback).not.toHaveBeenCalled();

    advance(1);
    advance(500);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('is cancelled when the delay becomes null', () => {
    const callback = vi.fn<() => void>();
    const { rerender } = renderHook(
      ({ delay }: { delay: number | null }) => useTimeout(callback, delay),
      { initialProps: { delay: 100 as number | null } },
    );

    rerender({ delay: null });
    advance(500);

    expect(callback).not.toHaveBeenCalled();
  });

  it('is cancelled when the component unmounts', () => {
    const callback = vi.fn<() => void>();
    const { unmount } = renderHook(() => useTimeout(callback, 100));

    unmount();
    advance(500);

    expect(callback).not.toHaveBeenCalled();
  });

  it('runs the latest callback without restarting the timer', () => {
    const first = vi.fn<() => void>();
    const second = vi.fn<() => void>();
    const { rerender } = renderHook(({ callback }) => useTimeout(callback, 100), {
      initialProps: { callback: first },
    });

    advance(60);
    rerender({ callback: second });
    advance(40);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
