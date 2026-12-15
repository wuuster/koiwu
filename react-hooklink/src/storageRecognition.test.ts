import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLocalStorage } from './useLocalStorage';
import { usePersistedState } from './usePersistedState';
import { useSessionStorage } from './useSessionStorage';

// What is known about a storage lasts as long as the page does, so each of these
// needs to be the first to use the storage it passes in. Keep them to one file.
const blockStorage = () =>
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('denied', 'SecurityError');
  });
const refuseSaving = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });

describe('recognising the browser storages passed in', () => {
  afterEach(() => vi.restoreAllMocks());

  it('finds what was kept before the browser storage passed in was recognised', () => {
    const explicit = window.localStorage;
    const blocked = blockStorage();
    const full = refuseSaving();
    const { result, rerender } = renderHook(() => ({
      named: usePersistedState('early', 'empty', { storage: explicit }),
      plain: useLocalStorage('early', 'empty'),
    }));
    const both = () => [result.current.named[0], result.current.plain[0]];

    act(() => result.current.named[1]('draft'));
    blocked.mockRestore();
    full.mockRestore();
    rerender();
    expect(both()).toEqual(['draft', 'draft']);

    act(() => result.current.plain[2]());
    const again = blockStorage();
    const fullAgain = refuseSaving();
    act(() => result.current.named[1]((current) => current + '!'));

    expect(both()).toEqual(['empty!', 'empty!']);
    again.mockRestore();
    fullAgain.mockRestore();
  });

  it('recognises sessionStorage passed in while localStorage is refused', () => {
    const blocked = blockStorage();
    const full = refuseSaving();
    const { result } = renderHook(() => ({
      named: usePersistedState('tab', 'empty', { storage: window.sessionStorage }),
      plain: useSessionStorage('tab', 'empty'),
    }));

    act(() => result.current.named[1]('draft'));

    expect([result.current.named[0], result.current.plain[0]]).toEqual(['draft', 'draft']);
    blocked.mockRestore();
    full.mockRestore();
  });

});
