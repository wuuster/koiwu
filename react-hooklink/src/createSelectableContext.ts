import {
  createContext,
  createElement,
  useContext,
  useInsertionEffect,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from 'react';
import { createEmitter } from './createEmitter';
import { missingProvider, type ContextProviderProps } from './createStrictContext';
import { useInspectable } from './inspect';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';
import { useSelected } from './useSelected';

// `committed` is the value React has put on screen. `latest` is the value the
// provider was last rendered with, which React may still throw away.
function createStore<T>(value: T) {
  const store = {
    committed: value,
    latest: value,
    rendering: false,
    // A component rendered in the same stretch of work as the provider has to see
    // the new value, or it could not match its props. One rendered later must not
    // until React has committed it, which may never happen.
    read: (): T => (store.rendering ? store.latest : store.committed),
    ...createEmitter(),
  };
  return store;
}

type Store<T> = ReturnType<typeof createStore<T>>;

export type UseContextSelector<T> = <R>(
  selector: (value: T) => R,
  isEqual?: (previous: R, next: R) => boolean,
) => R;

/**
 * A context whose consumers re-render only when the part they select changes.
 * Call it outside your components, and give the provider a new value rather
 * than mutating the old one. Pass `isEqual` if the selector builds a new object
 * or array and you want to compare its contents.
 *
 * const [StoreProvider, useStore] = createSelectableContext<State>('Store');
 * const name = useStore((state) => state.user.name);
 *
 * @example
 * ```tsx
 * import { memo, useState } from 'react';
 * import { createSelectableContext } from '@koiwu/react-hooklink';
 *
 * interface State {
 *   user: string;
 *   count: number;
 * }
 *
 * const [StoreProvider, useStore] = createSelectableContext<State>('Store');
 *
 * // Re-renders when `user` changes, not when `count` does.
 * const UserName = memo(function UserName() {
 *   return <p>{useStore((state) => state.user)}</p>;
 * });
 *
 * export function App() {
 *   const [state, setState] = useState<State>({ user: 'Koi', count: 0 });
 *
 *   return (
 *     <StoreProvider value={state}>
 *       <button onClick={() => setState({ ...state, count: state.count + 1 })}>{state.count}</button>
 *       <UserName />
 *     </StoreProvider>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/createSelectableContext.md
 */
export function createSelectableContext<T>(
  name: string,
): readonly [(props: ContextProviderProps<T>) => ReactElement, UseContextSelector<T>] {
  // The context holds a store that never changes, so it never re-renders anyone.
  const Context = createContext<Store<T> | null>(null);
  Context.displayName = name;

  function Provider({ value, children }: ContextProviderProps<T>) {
    const [store] = useState(() => createStore(value));
    // React renders without letting microtasks run, so this is true only until it
    // next stops.
    store.latest = value;
    store.rendering = true;
    queueMicrotask(() => {
      store.rendering = false;
    });
    // A long transition can stop midway, and what comes after the stop would get
    // the old value. This notices: the read gives something else by then, so
    // React redoes the whole update without stopping, as useSyncExternalStore
    // documents for a store that changes during a transition.
    useSyncExternalStore(store.subscribe, store.read, store.read);
    useInsertionEffect(() => {
      store.committed = value;
    }, [store, value]);
    useIsomorphicLayoutEffect(() => store.emit(), [store, value]);
    useInspectable('createSelectableContext', value, name);

    return createElement(Context.Provider, { value: store }, children);
  }

  function useSelector<R>(
    selector: (value: T) => R,
    isEqual?: (previous: R, next: R) => boolean,
  ): R {
    const store = useContext(Context);
    if (!store) throw missingProvider(name);

    return useSelected(store.subscribe, store.read, selector, isEqual);
  }

  return [Provider, useSelector];
}
