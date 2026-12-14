import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInterval } from './useInterval';

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('useInterval', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('runs repeatedly', () => {
    const callback = vi.fn<() => void>();
    renderHook(() => useInterval(callback, 100));

    advance(350);

    expect(callback).toHaveBeenCalledTimes(3);
  });

  it('pauses while the delay is null', () => {
    const callback = vi.fn<() => void>();
    const { rerender } = renderHook(
      ({ delay }: { delay: number | null }) => useInterval(callback, delay),
      { initialProps: { delay: null as number | null } },
    );

    advance(500);
    expect(callback).not.toHaveBeenCalled();

    rerender({ delay: 100 });
    advance(200);
    expect(callback).toHaveBeenCalledTimes(2);

    rerender({ delay: null });
    advance(500);
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('stops when the component unmounts', () => {
    const callback = vi.fn<() => void>();
    const { unmount } = renderHook(() => useInterval(callback, 100));

    unmount();
    advance(500);

    expect(callback).not.toHaveBeenCalled();
  });

  it('runs the latest callback without restarting the timer', () => {
    const first = vi.fn<() => void>();
    const second = vi.fn<() => void>();
    const { rerender } = renderHook(({ callback }) => useInterval(callback, 100), {
      initialProps: { callback: first },
    });

    advance(60);
    rerender({ callback: second });
    advance(40);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
