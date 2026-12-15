import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLocalStorage } from './useLocalStorage';
import { usePersistedState } from './usePersistedState';
import type { StorageProvider } from './useStored';

function memory(): StorageProvider & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

// A storage that can be told to refuse reads or writes.
function flaky() {
  const { data, ...storage } = memory();
  const can = { read: true, write: true, remove: true };
  const provider: StorageProvider = {
    getItem: (key) => {
      if (!can.read) throw new Error('cannot read');
      return storage.getItem(key);
    },
    setItem: (key, value) => {
      if (!can.write) throw new Error('cannot write');
      storage.setItem(key, value);
    },
    removeItem: (key) => {
      if (!can.remove) throw new Error('cannot remove');
      storage.removeItem(key);
    },
  };
  return { storage: provider, data, can };
}

describe('usePersistedState', () => {
  beforeEach(() => window.localStorage.clear());

  it('uses localStorage unless told otherwise', () => {
    const { result } = renderHook(() => usePersistedState('persisted', 1));

    act(() => result.current[1](2));

    expect(window.localStorage.getItem('persisted')).toBe('2');
  });

  it('shares a value localStorage refused, however it was asked for', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const plain = renderHook(() => useLocalStorage('refused', 'a'));
    const persisted = renderHook(() => usePersistedState('refused', 'a'));
    const named = renderHook(() =>
      usePersistedState('refused', 'a', { storage: window.localStorage }),
    );

    act(() => plain.result.current[1]('b'));

    expect(persisted.result.current[0]).toBe('b');
    expect(named.result.current[0]).toBe('b');
    setItem.mockRestore();
  });

  it('keeps components on the same provider in step', () => {
    const storage = memory();
    const first = renderHook(() => usePersistedState('name', 'Koi', { storage }));
    const second = renderHook(() => usePersistedState('name', 'Koi', { storage }));

    act(() => first.result.current[1]('Lofa'));
    expect(second.result.current[0]).toBe('Lofa');
    expect(storage.data.get('name')).toBe('"Lofa"');

    act(() => second.result.current[2]());
    expect(first.result.current[0]).toBe('Koi');
    expect(storage.data.size).toBe(0);
  });

  it('starts from the value given with it when the storage changes', () => {
    const ada = memory();
    const bo = memory();
    const { result, rerender } = renderHook(
      ({ storage, name }) => usePersistedState('profile', { name }, { storage }),
      { initialProps: { storage: ada, name: 'Ada' } },
    );

    rerender({ storage: bo, name: 'Bo' });
    expect(result.current[0]).toEqual({ name: 'Bo' });

    act(() => result.current[1]((profile) => ({ ...profile })));
    expect(bo.data.get('profile')).toBe('{"name":"Bo"}');
    expect(ada.data.size).toBe(0);
  });

  it('tells maps apart, though JSON writes them all alike', () => {
    const ada = memory();
    const bo = memory();
    const { result, rerender } = renderHook(
      ({ storage, entries }) =>
        usePersistedState('lookup', new Map([[entries, 1]]), { storage }),
      { initialProps: { storage: ada, entries: 'ada' } },
    );

    rerender({ storage: bo, entries: 'bo' });

    expect([...result.current[0].keys()]).toEqual(['bo']);
  });

  const run = () => 1;
  const walk = () => 2;
  it.each([
    ['a Set and a list', new Set(['a']), ['a']],
    ['a Date and its text', new Date(0), new Date(0).toISOString()],
    ['NaN and null', { n: NaN }, { n: null }],
    ['a missing field and an undefined one', {}, { n: undefined }],
    ['one callback and another', { go: run }, { go: walk }],
    ['a class and a plain object', new (class Point { x = 1 })(), { x: 1 }],
  ] as const)('starts a new storage from its own initial value, telling %s apart', (_, first, second) => {
    const { result, rerender } = renderHook(
      ({ storage, initial }: { storage: StorageProvider; initial: unknown }) =>
        usePersistedState('alike', initial, { storage }),
      { initialProps: { storage: memory(), initial: first as unknown } },
    );
    expect(result.current[0]).toBe(first);

    rerender({ storage: memory(), initial: second });

    expect(result.current[0]).toBe(second);
  });

  it('keeps a saved value as the same object for a provider written inline', () => {
    const stored = memory();
    stored.data.set('inline', '{"visits":1}');
    const { result, rerender } = renderHook(() =>
      usePersistedState('inline', { visits: 0 }, { storage: { ...stored } }),
    );
    const first = result.current[0];

    rerender();

    expect(first).toEqual({ visits: 1 });
    expect(result.current[0]).toBe(first);
  });

  it('keeps the initial value as the same object for a provider declared once', () => {
    const storage = memory();
    const { result, rerender } = renderHook(() => usePersistedState('once', { visits: 0 }, { storage }));
    const first = result.current[0];

    rerender();

    expect(result.current[0]).toBe(first);
  });

  it('keeps a removal the storage refused, until something newer is saved', () => {
    const { storage, data, can } = flaky();
    data.set('draft', '"saved"');
    const { result, rerender } = renderHook(() => usePersistedState('draft', '', { storage }));
    expect(result.current[0]).toBe('saved');

    can.remove = false;
    act(() => result.current[2]());
    rerender();
    expect(result.current[0]).toBe('');

    data.set('draft', '"from elsewhere"');
    rerender();
    expect(result.current[0]).toBe('from elsewhere');
  });

  it('keeps a refused value while the storage cannot be read', () => {
    const { storage, data, can } = flaky();
    data.set('draft', '"saved"');
    const { result, rerender } = renderHook(() => usePersistedState('draft', '', { storage }));
    can.write = false;
    act(() => result.current[1]('unsaved'));

    can.read = false;
    rerender();
    expect(result.current[0]).toBe('unsaved');

    can.read = true;
    rerender();
    expect(result.current[0]).toBe('unsaved');

    data.set('draft', '"from elsewhere"');
    rerender();
    expect(result.current[0]).toBe('from elsewhere');
  });

  it('starts comparing at the first good read when saving and reading both failed', () => {
    const { storage, data, can } = flaky();
    data.set('draft', '"saved"');
    const { result, rerender } = renderHook(() => usePersistedState('draft', '', { storage }));
    can.read = false;
    can.write = false;
    act(() => result.current[1]('unsaved'));
    expect(result.current[0]).toBe('unsaved');

    can.read = true;
    rerender();
    expect(result.current[0]).toBe('unsaved');

    data.set('draft', '"from elsewhere"');
    rerender();
    expect(result.current[0]).toBe('from elsewhere');
  });

  it('keeps the value in memory when the provider refuses it', () => {
    const storage: StorageProvider = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {},
    };
    const { result } = renderHook(() => usePersistedState('count', 0, { storage }));

    act(() => result.current[1](3));

    expect(result.current[0]).toBe(3);
  });
});
