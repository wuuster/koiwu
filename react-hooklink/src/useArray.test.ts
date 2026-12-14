import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useArray } from './useArray';

describe('useArray', () => {
  it('starts empty by default', () => {
    const { result } = renderHook(() => useArray<string>());

    expect(result.current.items).toEqual([]);
  });

  it('adds, updates and removes items without mutating the original', () => {
    const initial = ['a', 'b'];
    const { result } = renderHook(() => useArray(initial));

    act(() => result.current.push('c', 'd'));
    expect(result.current.items).toEqual(['a', 'b', 'c', 'd']);

    act(() => result.current.updateAt(1, 'B'));
    expect(result.current.items).toEqual(['a', 'B', 'c', 'd']);

    act(() => result.current.removeAt(0));
    expect(result.current.items).toEqual(['B', 'c', 'd']);

    expect(initial).toEqual(['a', 'b']);
  });

  it('ignores an index that does not exist', () => {
    const { result } = renderHook(() => useArray([1, 2]));

    act(() => result.current.updateAt(5, 9));
    act(() => result.current.removeAt(-1));

    expect(result.current.items).toEqual([1, 2]);
  });

  it('clears, replaces and resets', () => {
    const { result } = renderHook(() => useArray([1, 2]));

    act(() => result.current.clear());
    expect(result.current.items).toEqual([]);

    act(() => result.current.setItems([3]));
    expect(result.current.items).toEqual([3]);

    act(() => result.current.reset());
    expect(result.current.items).toEqual([1, 2]);
  });
});
