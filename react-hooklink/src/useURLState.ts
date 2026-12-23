import { useCallback, useSyncExternalStore, type SetStateAction } from 'react';
import { createEmitter } from './createEmitter';
import { useInspectable } from './inspect';

export interface URLStateOptions {
  /** Add a history entry for each change, so Back undoes it. */
  push?: boolean;
}

const changes = /* @__PURE__ */ createEmitter();

function subscribe(onChange: () => void) {
  const unsubscribe = changes.subscribe(onChange);
  window.addEventListener('popstate', onChange);
  return () => {
    unsubscribe();
    window.removeEventListener('popstate', onChange);
  };
}

const read = (key: string) => new URLSearchParams(window.location.search).get(key);

function write(key: string, value: string | null, push: boolean) {
  const url = new URL(window.location.href);
  if (value === null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);

  window.history[push ? 'pushState' : 'replaceState'](window.history.state, '', url);
  changes.emit();
}

const serverParam = () => null;

/**
 * State kept in a query parameter such as `?tab=settings`, so it can be shared
 * as a link. Returns `[value, set, remove]`. `initialValue` is used when the
 * parameter is missing. Changes a router makes itself show up on its next render.
 *
 * @example
 * ```tsx
 * import { useURLState } from '@koiwu/react-hooklink';
 *
 *
 * export function Tabs() {
 *   const [tab, setTab] = useURLState('tab', 'profile');
 *
 *   return <button onClick={() => setTab('billing')}>{tab}</button>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useURLState.md
 */
export function useURLState(
  key: string,
  initialValue = '',
  options: URLStateOptions = {},
): readonly [string, (action: SetStateAction<string>) => void, () => void] {
  const value = useSyncExternalStore(subscribe, () => read(key), serverParam) ?? initialValue;
  const { push = false } = options;

  const set = useCallback(
    (action: SetStateAction<string>) => {
      const next = typeof action === 'function' ? action(read(key) ?? initialValue) : action;
      write(key, next, push);
    },
    [key, initialValue, push],
  );
  const remove = useCallback(() => write(key, null, push), [key, push]);

  useInspectable('useURLState', value, key);

  return [value, set, remove];
}
