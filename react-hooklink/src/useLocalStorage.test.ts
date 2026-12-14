import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLocalStorage } from './useLocalStorage';

describe('useLocalStorage', () => {
  beforeEach(() => window.localStorage.clear());

  it('starts with the initial value and saves changes', () => {
    const { result, unmount } = renderHook(() => useLocalStorage('count', 0));
    expect(result.current[0]).toBe(0);

    act(() => result.current[1](1));
    act(() => result.current[1]((current) => current + 1));
    expect(result.current[0]).toBe(2);
    expect(window.localStorage.getItem('count')).toBe('2');

    unmount();
    expect(renderHook(() => useLocalStorage('count', 0)).result.current[0]).toBe(2);
  });

  it('removes the saved value', () => {
    const { result } = renderHook(() => useLocalStorage('name', 'Koi'));
    act(() => result.current[1]('Other'));

    act(() => result.current[2]());

    expect(result.current[0]).toBe('Koi');
    expect(window.localStorage.getItem('name')).toBeNull();
  });

  it('uses the initial value when the saved text is not JSON', () => {
    window.localStorage.setItem('broken', '{oops');

    const { result } = renderHook(() => useLocalStorage('broken', 'fallback'));

    expect(result.current[0]).toBe('fallback');
  });

  it('keeps one value when the initial value is a new array each render', () => {
    const { result, rerender } = renderHook(() => useLocalStorage<string[]>('list', []));
    const first = result.current[0];

    rerender();

    expect(result.current[0]).toBe(first);
  });

  it('keeps components using the same key in step', () => {
    const first = renderHook(() => useLocalStorage('theme', 'light'));
    const second = renderHook(() => useLocalStorage('theme', 'light'));

    act(() => first.result.current[1]('dark'));

    expect(second.result.current[0]).toBe('dark');
  });

  it('picks up changes made in another tab', () => {
    const { result } = renderHook(() => useLocalStorage('theme', 'light'));

    act(() => {
      window.localStorage.setItem('theme', '"dark"');
      window.dispatchEvent(new StorageEvent('storage', { key: 'theme' }));
    });

    expect(result.current[0]).toBe('dark');
  });

  it('still works when the browser refuses to save', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const { result } = renderHook(() => useLocalStorage('blocked', 'a'));

    act(() => result.current[1]('b'));

    expect(result.current[0]).toBe('b');
    setItem.mockRestore();
  });
});
