import { act, render, renderHook } from '@testing-library/react';
import { createElement, Suspense } from 'react';
import { describe, expect, it } from 'vitest';
import { useGlobalState } from './useGlobalState';

// The store outlives each test, so every test uses its own key.
describe('useGlobalState', () => {
  it('shares one value between components', () => {
    const first = renderHook(() => useGlobalState('shared', 0));
    const second = renderHook(() => useGlobalState('shared', 0));

    act(() => first.result.current[1](1));
    act(() => second.result.current[1]((current) => current + 1));

    expect(first.result.current[0]).toBe(2);
    expect(second.result.current[0]).toBe(2);
  });

  it('keeps different keys apart', () => {
    const left = renderHook(() => useGlobalState('left', 'l'));
    const right = renderHook(() => useGlobalState('right', 'r'));

    act(() => left.result.current[1]('changed'));

    expect(right.result.current[0]).toBe('r');
  });

  it('lets the first initial value win', () => {
    renderHook(() => useGlobalState('first-wins', 'a'));
    const second = renderHook(() => useGlobalState('first-wins', 'b'));

    expect(second.result.current[0]).toBe('a');
  });

  it('gives a new key its own initial value', () => {
    const { result, rerender } = renderHook(
      ({ user }) => useGlobalState(`profile-${user}`, { user }),
      { initialProps: { user: 'alice' } },
    );

    rerender({ user: 'bob' });
    expect(result.current[0]).toEqual({ user: 'bob' });

    act(() => result.current[1]((profile) => ({ ...profile })));
    expect(result.current[0]).toEqual({ user: 'bob' });
  });

  it('agrees on one initial value for components that appear together', () => {
    const { result } = renderHook(() => [
      useGlobalState('together', 'a'),
      useGlobalState('together', 'b'),
    ]);

    expect(result.current[0]![0]).toBe(result.current[1]![0]);
  });

  it('ignores a render that never reached the screen', () => {
    const never = new Promise<never>(() => {});
    function Abandoned(): null {
      useGlobalState('abandoned', 'never shown');
      throw never;
    }
    render(createElement(Suspense, { fallback: 'loading' }, createElement(Abandoned))).unmount();

    const { result } = renderHook(() => useGlobalState('abandoned', 'shown'));

    expect(result.current[0]).toBe('shown');
  });

  it('keeps the value after every component unmounts', () => {
    const first = renderHook(() => useGlobalState('kept', 0));
    act(() => first.result.current[1](5));
    first.unmount();

    expect(renderHook(() => useGlobalState('kept', 0)).result.current[0]).toBe(5);
  });
});
