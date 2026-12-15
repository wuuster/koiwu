import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

  it('does not crash where cookies are blocked', () => {
    const denied = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    const get = vi.spyOn(Document.prototype, 'cookie', 'get').mockImplementation(denied);
    const set = vi.spyOn(Document.prototype, 'cookie', 'set').mockImplementation(denied);
    const { result } = renderHook(() => useCookie('theme'));

    act(() => result.current[1]('dark'));

    expect(result.current[0]).toBeUndefined();
    expect(get).toHaveBeenCalled();
    expect(set).toHaveBeenCalled();
    get.mockRestore();
    set.mockRestore();
  });

  it('refuses text that would add its own attributes', () => {
    const sneaky = renderHook(() => useCookie('a=1; Domain=evil.test; x'));
    const plain = renderHook(() => useCookie('plain'));
    const sameSite = 'Lax; Domain=evil.test' as 'Lax';

    expect(() => sneaky.result.current[1]('v')).toThrow('name');
    expect(() => plain.result.current[1]('v', { path: '/; Secure' })).toThrow('path');
    expect(() => plain.result.current[2]({ domain: 'a.test\n' })).toThrow('domain');
    expect(() => plain.result.current[1]('v', { sameSite })).toThrow('sameSite');
    expect(document.cookie).toBe('');
  });

  it('refuses a maxAge that cannot be a number of seconds', () => {
    const { result } = renderHook(() => useCookie('plain'));

    for (const maxAge of [Number.NaN, Infinity, 1e21, null, '60; Domain=evil.test']) {
      expect(() => result.current[1]('v', { maxAge: maxAge as number })).toThrow('maxAge');
    }
    expect(document.cookie).toBe('');
  });

  it('rounds a fraction of a second down, which browsers would otherwise ignore', () => {
    const set = vi.spyOn(Document.prototype, 'cookie', 'set');
    const { result } = renderHook(() => useCookie('plain'));

    act(() => result.current[1]('v', { maxAge: 90.7 }));

    expect(set).toHaveBeenLastCalledWith(expect.stringMatching(/Max-Age=90$/));
    set.mockRestore();
  });

  it('reads an existing cookie, even a badly encoded one', () => {
    document.cookie = 'raw=100%';

    const { result } = renderHook(() => useCookie('raw'));

    expect(result.current[0]).toBe('100%');
  });
});
