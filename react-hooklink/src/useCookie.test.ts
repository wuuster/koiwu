import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useCookie } from './useCookie';

describe('useCookie', () => {
  afterEach(() => {
    for (const entry of document.cookie.split('; ')) {
      document.cookie = `${entry.split('=')[0]}=; Max-Age=0; Path=/`;
    }
  });

  it('sets, reads and removes a cookie', () => {
    const { result } = renderHook(() => useCookie('theme'));
    expect(result.current[0]).toBeUndefined();

    act(() => result.current[1]('dark mode; v=2'));
    expect(result.current[0]).toBe('dark mode; v=2');
    expect(document.cookie).toBe('theme=dark%20mode%3B%20v%3D2');

    act(() => result.current[2]());
    expect(result.current[0]).toBeUndefined();
    expect(document.cookie).toBe('');
  });

  it('keeps components using the same cookie in step', () => {
    const first = renderHook(() => useCookie('lang'));
    const second = renderHook(() => useCookie('lang'));

    act(() => first.result.current[1]('en'));

    expect(second.result.current[0]).toBe('en');
  });

  it('reads an existing cookie, even a badly encoded one', () => {
    document.cookie = 'raw=100%';

    const { result } = renderHook(() => useCookie('raw'));

    expect(result.current[0]).toBe('100%');
  });
});
