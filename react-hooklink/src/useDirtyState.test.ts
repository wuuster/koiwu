import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDirtyState } from './useDirtyState';

const beforeUnload = () => {
  const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
  window.dispatchEvent(event);
  return event;
};

describe('useDirtyState', () => {
  it('is clean at first and dirty once the value changes', () => {
    const { result, rerender } = renderHook(({ v }) => useDirtyState(v), { initialProps: { v: { a: 1 } } });
    expect(result.current.dirty).toBe(false);
    rerender({ v: { a: 1 } }); // a new object with the same content
    expect(result.current.dirty).toBe(false);
    rerender({ v: { a: 2 } });
    expect(result.current.dirty).toBe(true);
    rerender({ v: { a: 1 } }); // back to what it was
    expect(result.current.dirty).toBe(false);
  });

  it('can start from a different saved value', () => {
    const { result } = renderHook(() => useDirtyState('draft', { initialValue: 'saved' }));
    expect(result.current).toMatchObject({ dirty: true, baseline: 'saved' });
  });

  it('markClean() counts the current value as saved', () => {
    const { result, rerender } = renderHook(({ v }) => useDirtyState(v), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    act(() => result.current.markClean());
    expect(result.current).toMatchObject({ dirty: false, baseline: 'b' });
  });

  it('markClean(saved) keeps edits made while the save was running dirty', () => {
    const { result, rerender } = renderHook(({ v }) => useDirtyState(v), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    rerender({ v: 'b, then more' }); // typed while 'b' was being sent
    act(() => result.current.markClean('b'));
    expect(result.current).toMatchObject({ dirty: true, baseline: 'b' });
  });

  it('markClean(undefined) saves undefined, not the current value', () => {
    const { result, rerender } = renderHook(({ v }) => useDirtyState<string | undefined>(v), { initialProps: { v: 'a' as string | undefined } });
    rerender({ v: 'b' });
    act(() => result.current.markClean(undefined));
    expect(result.current.baseline).toBeUndefined();
    expect(result.current.dirty).toBe(true);
  });

  it('uses a custom comparison', () => {
    const { result, rerender } = renderHook(({ v }) => useDirtyState(v, { isEqual: (a, b) => a.toLowerCase() === b.toLowerCase() }), { initialProps: { v: 'Ada' } });
    rerender({ v: 'ADA' });
    expect(result.current.dirty).toBe(false);
  });

  it('asks the browser to confirm leaving only when asked and only while dirty', () => {
    const { rerender, unmount } = renderHook(({ v }) => useDirtyState(v, { warnOnLeave: true }), { initialProps: { v: 'a' } });
    expect(beforeUnload().defaultPrevented).toBe(false);
    rerender({ v: 'b' });
    expect(beforeUnload().defaultPrevented).toBe(true);
    unmount();
    expect(beforeUnload().defaultPrevented).toBe(false);

    const quiet = renderHook(({ v }) => useDirtyState(v), { initialProps: { v: 'a' } });
    quiet.rerender({ v: 'b' });
    expect(beforeUnload().defaultPrevented).toBe(false);
  });
});
