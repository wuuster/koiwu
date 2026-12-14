import { act, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScroll } from './useScroll';

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

// jsdom has no layout, so set the position by hand and then fire the event.
function scroll(target: Element | Window, x: number, y: number) {
  const [left, top] =
    target === window
      ? (['scrollX', 'scrollY'] as const)
      : (['scrollLeft', 'scrollTop'] as const);
  Object.defineProperty(target, left, { value: x, configurable: true });
  Object.defineProperty(target, top, { value: y, configurable: true });
  fireEvent.scroll(target);
}

describe('useScroll', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    scroll(window, 0, 0);
  });

  it('follows the page, at most once per interval', () => {
    const { result } = renderHook(() => useScroll());
    expect(result.current).toEqual({ x: 0, y: 0 });

    scroll(window, 0, 50);
    advance(50);
    scroll(window, 0, 120);
    expect(result.current.y).toBe(0);

    advance(50);
    expect(result.current).toEqual({ x: 0, y: 120 });
  });

  it('follows an element once it exists', () => {
    const element = document.createElement('div');
    const { result, rerender } = renderHook(
      ({ target }: { target: Element | null }) => useScroll(target),
      { initialProps: { target: null as Element | null } },
    );

    rerender({ target: element });
    scroll(element, 10, 20);
    advance(100);

    expect(result.current).toEqual({ x: 10, y: 20 });
  });

  it('keeps the same object while the position is unchanged', () => {
    const { result, rerender } = renderHook(() => useScroll());
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });
});
