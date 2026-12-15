import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useResettableState } from './useResettableState';

describe('useResettableState', () => {
  it('changes like useState and goes back to the first value', () => {
    const { result } = renderHook(() => useResettableState(() => 5));

    act(() => result.current[1]((current) => current + 1));
    act(() => result.current[1]((current) => current + 1));
    expect(result.current[0]).toBe(7);

    act(() => result.current[2]());
    expect(result.current[0]).toBe(5);
  });

  it('can hold a function', () => {
    const first = () => 'first';
    const { result } = renderHook(() => useResettableState<() => string>(() => first));

    expect(result.current[0]).toBe(first);
    act(() => result.current[2]());
    expect(result.current[0]).toBe(first);
  });
});
