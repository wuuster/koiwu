import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStateRef } from './useStateRef';

describe('useStateRef', () => {
  it('updates the ref before the next render', () => {
    const { result } = renderHook(() => useStateRef(0));

    act(() => {
      const [, set, ref] = result.current;
      set(5);
      expect(ref.current).toBe(5);
      expect(result.current[0]).toBe(0);
    });

    expect(result.current[0]).toBe(5);
  });

  it('builds each function update on the latest value', () => {
    const { result } = renderHook(() => useStateRef(0));

    act(() => {
      const [, set] = result.current;
      set((current) => current + 1);
      set((current) => current + 1);
    });

    expect(result.current[0]).toBe(2);
    expect(result.current[2].current).toBe(2);
  });

  it('can hold a function as its value', () => {
    const first = () => 'first';
    const second = () => 'second';
    const { result } = renderHook(() => useStateRef(() => first));

    act(() => result.current[1](() => second));

    expect(result.current[0]).toBe(second);
    expect(result.current[2].current).toBe(second);
  });

  it('keeps the same setter and ref between renders', () => {
    const { result } = renderHook(() => useStateRef(0));
    const [, set, ref] = result.current;

    act(() => set(1));

    expect(result.current[1]).toBe(set);
    expect(result.current[2]).toBe(ref);
  });
});
