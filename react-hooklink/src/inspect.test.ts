import { createElement } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspector } from './inspect';
import { useAsyncReducer } from './useAsyncReducer';
import { useBoolean } from './useBoolean';
import { useGlobalState } from './useGlobalState';
import { useLocalStorage } from './useLocalStorage';

const found = () =>
  inspector.entries().map(({ hook, label, value }) => ({ hook, label, value }));

describe('inspector', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => act(() => inspector.disable()));

  it('collects nothing until it is enabled', () => {
    renderHook(() => useBoolean(true, { label: 'open' }));

    expect(found()).toEqual([]);
  });

  it('lists values by label or key, follows changes and forgets unmounted ones', () => {
    inspector.enable();
    const listener = vi.fn();
    const stop = inspector.subscribe(listener);
    const { result, unmount } = renderHook(() => ({
      open: useBoolean(false, { label: 'open' }),
      stored: useLocalStorage('visits', 1),
      shared: useGlobalState('inspected', 'a'),
    }));

    expect(found()).toEqual([
      { hook: 'useBoolean', label: 'open', value: false },
      { hook: 'useLocalStorage', label: 'visits', value: 1 },
      { hook: 'useGlobalState', label: 'inspected', value: 'a' },
    ]);

    act(() => result.current.open.setTrue());
    expect(found()[0]?.value).toBe(true);
    expect(listener).toHaveBeenCalled();

    unmount();
    expect(found()).toEqual([]);
    stop();
  });

  it('stays quiet when a render changes nothing', () => {
    inspector.enable();
    const { rerender } = renderHook(() => useBoolean(false));
    const listener = vi.fn();
    const stop = inspector.subscribe(listener);

    rerender();

    expect(listener).not.toHaveBeenCalled();
    stop();
  });

  it('reports values without any way to change them', () => {
    inspector.enable();
    renderHook(() => useBoolean(false, { label: 'open' }));

    expect(Object.keys(inspector.entries()[0]!).sort()).toEqual(['hook', 'id', 'label', 'value']);
  });

  it('hands out copies, so changing one changes nothing', () => {
    inspector.enable();
    const { result } = renderHook(() =>
      useGlobalState('copied', { user: { name: 'Koi' }, tags: new Set(['a']), save: () => {} }),
    );
    const copy = inspector.entries()[0]!.value as {
      user: { name: string };
      tags: Set<string>;
      save: unknown;
    };

    copy.user.name = 'changed';
    copy.tags.add('b');

    expect(result.current[0].user.name).toBe('Koi');
    expect([...result.current[0].tags]).toEqual(['a']);
    expect(copy.save).toBe('[function]');
  });

  it('copes with dates, maps, loops and page elements', () => {
    inspector.enable();
    const box = document.createElement('div');
    const original = { when: new Date(0), ids: new Map([['a', [1]]]), box, self: null as unknown };
    original.self = original;
    renderHook(() => useGlobalState('tangled', original));

    const copy = inspector.entries()[0]!.value as typeof original;

    expect(copy).not.toBe(original);
    expect(copy.self).toBe(copy);
    expect(copy.when).toEqual(original.when);
    expect(copy.when).not.toBe(original.when);
    expect(copy.ids.get('a')).toEqual([1]);
    expect(copy.ids.get('a')).not.toBe(original.ids.get('a'));
    expect(copy.box).toBe('[DIV]');
  });

  it('only names the window and React elements, and describes errors', () => {
    inspector.enable();
    renderHook(() =>
      useGlobalState('named', {
        page: window,
        icon: createElement('b'),
        failed: new RangeError('too far'),
      }),
    );

    expect(inspector.entries()[0]!.value).toEqual({
      page: '[window]',
      icon: '[React element]',
      failed: { name: 'RangeError', message: 'too far' },
    });
  });

  it('does not run getters, and one unreadable value does not hide the rest', () => {
    inspector.enable();
    const getter = vi.fn(() => {
      throw new Error('getter ran');
    });
    const withGetter = Object.defineProperty({ fine: 1 }, 'computed', { enumerable: true, get: getter });
    const hostile = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error('proxy ran');
        },
      },
    );
    renderHook(() => {
      useGlobalState('getters', withGetter);
      useGlobalState('hostile', hostile);
      useGlobalState('plain', 3);
    });

    const all = inspector.entries().map(({ label, value }) => [label, value]);

    expect(getter).not.toHaveBeenCalled();
    expect(all).toEqual([
      ['getters', { fine: 1, computed: '[accessor]' }],
      ['hostile', '[unreadable]'],
      ['plain', 3],
    ]);
  });

  it('does not run getters on errors, maps and sets, and copies what they hold', () => {
    inspector.enable();
    const ran = vi.fn();
    const trap = { enumerable: true, get: () => ran() as unknown };
    const failure = Object.defineProperty(new Error('fine'), 'message', trap);
    class Custom extends Error {
      get name() {
        return ran() as string;
      }
    }
    const subclass = new Custom();
    const inner = { deep: [1] };
    const odd = Object.defineProperty(new Error('odd'), 'message', { value: inner });
    const lookup = Object.defineProperty(new Map([['a', { n: 1 }]]), Symbol.iterator, trap);
    const group = Object.defineProperty(new Set([{ n: 2 }]), Symbol.iterator, trap);
    renderHook(() => {
      useGlobalState('failure', failure);
      useGlobalState('subclass', subclass);
      useGlobalState('odd', odd);
      useGlobalState('lookup', lookup);
      useGlobalState('group', group);
    });

    const all = Object.fromEntries(inspector.entries().map(({ label, value }) => [label, value]));

    expect(ran).not.toHaveBeenCalled();
    expect(all.failure).toEqual({ name: 'Error', message: '[accessor]' });
    expect(all.subclass).toEqual({ name: '[accessor]', message: '' });
    expect(all.lookup).toEqual(new Map([['a', { n: 1 }]]));
    expect(all.group).toEqual(new Set([{ n: 2 }]));
    // A message that is an object is a copy, so changing it changes nothing here.
    const shown = (all.odd as { message: typeof inner }).message;
    expect(shown).toEqual(inner);
    expect(shown).not.toBe(inner);
  });

  it('lists a hook built on another one only once', () => {
    inspector.enable();
    renderHook(() => useAsyncReducer((state: number) => state, 0, { label: 'count' }));

    expect(found()).toEqual([{ hook: 'useAsyncReducer', label: 'count', value: 0 }]);
  });
});
