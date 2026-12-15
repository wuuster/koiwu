import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLocalStorage } from './useLocalStorage';
import { usePersistedState } from './usePersistedState';

// Some browsers refuse access to the storage itself, not just to its contents.
const blockStorage = () =>
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('denied', 'SecurityError');
  });

describe('useLocalStorage', () => {
  beforeEach(() => window.localStorage.clear());
  // A test that fails halfway must not leave storage blocked for the next one.
  afterEach(() => vi.restoreAllMocks());

  it('forgets a value kept while storage was blocked once a newer one is saved', () => {
    const { result, rerender } = renderHook(() => useLocalStorage('draft', 'empty'));
    const blocked = blockStorage();
    act(() => result.current[1]('draft'));
    expect(result.current[0]).toBe('draft');

    blocked.mockRestore();
    rerender();
    act(() => result.current[1]('new'));
    expect(window.localStorage.getItem('draft')).toBe('"new"');

    const again = blockStorage();
    act(() => result.current[1]((current) => current + '!'));

    // It could not be read, so only what is known now can be shown.
    expect(result.current[0]).toBe('empty!');
    again.mockRestore();
  });

  it('does not bring back a value that was removed once storage works again', () => {
    const { result, rerender } = renderHook(() => useLocalStorage('draft', 'empty'));
    const blocked = blockStorage();
    act(() => result.current[1]('draft'));
    blocked.mockRestore();
    rerender();

    act(() => result.current[2]());
    expect(result.current[0]).toBe('empty');

    const again = blockStorage();
    act(() => result.current[1]((current) => current + '!'));

    expect(result.current[0]).toBe('empty!');
    again.mockRestore();
  });

  const refuseSaving = () =>
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

  it('treats window.localStorage passed in as the same storage as the hook', () => {
    const explicit = window.localStorage;
    const { result, rerender } = renderHook(() => ({
      named: usePersistedState('named', 'empty', { storage: explicit }),
      plain: useLocalStorage('named', 'empty'),
    }));
    const both = () => [result.current.named[0], result.current.plain[0]];

    const blocked = blockStorage();
    const full = refuseSaving();
    act(() => result.current.named[1]('draft'));
    expect(both()).toEqual(['draft', 'draft']);

    blocked.mockRestore();
    full.mockRestore();
    rerender();
    act(() => result.current.plain[2]());
    expect(both()).toEqual(['empty', 'empty']);

    const again = blockStorage();
    const fullAgain = refuseSaving();
    act(() => result.current.named[1]((current) => current + '!'));

    expect(both()).toEqual(['empty!', 'empty!']);
    again.mockRestore();
    fullAgain.mockRestore();
  });

  it('keeps a value that was kept in memory when storage works again', () => {
    const { result, rerender } = renderHook(() => useLocalStorage('draft', 'empty'));
    const blocked = blockStorage();
    act(() => result.current[1]('draft'));

    blocked.mockRestore();
    rerender();

    expect(result.current[0]).toBe('draft');
  });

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

  it('gives a new key its own initial value', () => {
    const { result, rerender } = renderHook(
      ({ user }) => useLocalStorage(`profile-${user}`, { user, visits: 0 }),
      { initialProps: { user: 'alice' } },
    );

    rerender({ user: 'bob' });
    expect(result.current[0]).toEqual({ user: 'bob', visits: 0 });

    act(() => result.current[1]((profile) => ({ ...profile, visits: profile.visits + 1 })));
    expect(window.localStorage.getItem('profile-bob')).toBe('{"user":"bob","visits":1}');
    expect(window.localStorage.getItem('profile-alice')).toBeNull();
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

  it('lets a later save from another tab replace one that was refused', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const { result } = renderHook(() => useLocalStorage('full', 'a'));
    act(() => result.current[1]('mine'));
    expect(result.current[0]).toBe('mine');
    setItem.mockRestore();

    act(() => {
      window.localStorage.setItem('full', '"theirs"');
      window.dispatchEvent(new StorageEvent('storage', { key: 'full' }));
    });

    expect(result.current[0]).toBe('theirs');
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
