import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useEventListener } from './useEventListener';

describe('useEventListener', () => {
  it('listens on window and stops on unmount', () => {
    const handler = vi.fn<(event: Event) => void>();
    const { unmount } = renderHook(() => useEventListener('click', handler));

    fireEvent.click(window);
    unmount();
    fireEvent.click(window);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('stops listening when the signal aborts', () => {
    const controller = new AbortController();
    const handler = vi.fn<(event: Event) => void>();
    renderHook(() =>
      useEventListener('click', handler, undefined, { signal: controller.signal }),
    );

    fireEvent.click(window);
    controller.abort();
    fireEvent.click(window);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('waits for a target, then follows it', () => {
    const first = document.createElement('div');
    const second = document.createElement('div');
    const handler = vi.fn<(event: Event) => void>();
    const { rerender } = renderHook(
      ({ target }: { target: HTMLElement | null }) => useEventListener('click', handler, target),
      { initialProps: { target: null as HTMLElement | null } },
    );

    fireEvent.click(window);
    expect(handler).not.toHaveBeenCalled();

    rerender({ target: first });
    fireEvent.click(first);
    rerender({ target: second });
    fireEvent.click(first);
    fireEvent.click(second);

    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('does not re-subscribe for a new handler or inline options', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const first = vi.fn<(event: Event) => void>();
    const second = vi.fn<(event: Event) => void>();
    const { rerender } = renderHook(
      ({ handler }) => useEventListener('resize', handler, window, { passive: true }),
      { initialProps: { handler: first } },
    );
    const subscriptions = add.mock.calls.length;

    rerender({ handler: second });
    fireEvent(window, new Event('resize'));

    expect(add.mock.calls.length).toBe(subscriptions);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    add.mockRestore();
  });
});
