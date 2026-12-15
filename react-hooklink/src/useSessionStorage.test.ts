import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useLocalStorage } from './useLocalStorage';
import { useSessionStorage } from './useSessionStorage';

describe('useSessionStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('saves to sessionStorage, apart from the same key in localStorage', () => {
    const { result } = renderHook(() => ({
      session: useSessionStorage('step', 1),
      local: useLocalStorage('step', 1),
    }));

    act(() => result.current.session[1](2));

    expect(result.current.session[0]).toBe(2);
    expect(result.current.local[0]).toBe(1);
    expect(window.sessionStorage.getItem('step')).toBe('2');
    expect(window.localStorage.getItem('step')).toBeNull();
  });
});
