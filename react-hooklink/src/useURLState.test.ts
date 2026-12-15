import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useURLState } from './useURLState';

describe('useURLState', () => {
  beforeEach(() => window.history.replaceState(null, '', '/page?keep=1#part'));

  it('writes to the query and leaves the rest of the URL alone', () => {
    const first = renderHook(() => useURLState('tab', 'home'));
    const second = renderHook(() => useURLState('tab', 'home'));
    expect(first.result.current[0]).toBe('home');

    act(() => first.result.current[1]('settings'));
    expect(second.result.current[0]).toBe('settings');
    expect(window.location.search).toBe('?keep=1&tab=settings');
    expect(window.location.hash).toBe('#part');

    act(() => first.result.current[1]((current) => `${current}-2`));
    expect(second.result.current[0]).toBe('settings-2');

    act(() => second.result.current[2]());
    expect(first.result.current[0]).toBe('home');
    expect(window.location.search).toBe('?keep=1');
  });

  it('can add history entries, and follows Back', () => {
    const { result } = renderHook(() => useURLState('page', '1', { push: true }));
    const length = window.history.length;

    act(() => result.current[1]('2'));
    expect(window.history.length).toBe(length + 1);

    act(() => {
      window.history.replaceState(null, '', '/page?page=9');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current[0]).toBe('9');
  });
});
