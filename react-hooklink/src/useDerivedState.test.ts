import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDerivedState } from './useDerivedState';
import { useGlobalState } from './useGlobalState';

describe('useDerivedState', () => {
  it('re-renders only when the computed result changes', () => {
    let renders = 0;
    const reader = renderHook(() => {
      renders += 1;
      return useDerivedState('derived-cart', [], (items: string[]) => items.length > 0);
    });
    const writer = renderHook(() => useGlobalState<string[]>('derived-cart', []));
    expect(reader.result.current[0]).toBe(false);

    act(() => writer.result.current[1](['apple']));
    expect(reader.result.current[0]).toBe(true);

    const before = renders;
    act(() => writer.result.current[1](['apple', 'pear']));
    expect(renders).toBe(before);
  });

  it('can change the value without re-rendering for it', () => {
    let renders = 0;
    const button = renderHook(() => {
      renders += 1;
      return useDerivedState('derived-count', 0, () => null);
    });
    const reader = renderHook(() => useGlobalState('derived-count', 0));
    const before = renders;

    act(() => button.result.current[1]((count) => count + 1));
    act(() => button.result.current[1]((count) => count + 1));

    expect(reader.result.current[0]).toBe(2);
    expect(renders).toBe(before);
  });

  it('gives a new key its own initial value', () => {
    const { result, rerender } = renderHook(
      ({ user }) => useDerivedState(`derived-${user}`, { user }, (p: { user: string }) => p.user),
      { initialProps: { user: 'alice' } },
    );

    rerender({ user: 'bob' });

    expect(result.current[0]).toBe('bob');
  });

  it('accepts a selector that builds a new array, with a comparison', () => {
    const sameLength = (a: string[], b: string[]) => a.length === b.length;
    const { result } = renderHook(() =>
      useDerivedState('derived-list', ['a'], (items: string[]) => [...items], sameLength),
    );

    expect(result.current[0]).toEqual(['a']);
  });
});
