import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useObjectState } from './useObjectState';

const initial = { name: 'Koi', count: 0 };

describe('useObjectState', () => {
  it('merges changes without mutating the old object', () => {
    const { result } = renderHook(() => useObjectState(initial));

    act(() => result.current[1]({ count: 1 }));

    expect(result.current[0]).toEqual({ name: 'Koi', count: 1 });
    expect(initial.count).toBe(0);
  });

  it('applies several function updates in a row', () => {
    const { result } = renderHook(() => useObjectState(initial));

    act(() => {
      const [, update] = result.current;
      update((current) => ({ count: current.count + 1 }));
      update((current) => ({ count: current.count + 1 }));
    });

    expect(result.current[0].count).toBe(2);
  });

  it('resets to the initial value', () => {
    const { result } = renderHook(() => useObjectState(() => ({ ...initial })));

    act(() => result.current[1]({ name: 'Other' }));
    act(() => result.current[2]());

    expect(result.current[0]).toEqual(initial);
  });
});
