import {
  createContext,
  createElement,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from 'react';
import { createEmitter } from './createEmitter';
import { missingProvider, type ContextProviderProps } from './createStrictContext';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

const createStore = <T>(value: T) => ({ value, ...createEmitter() });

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
 */
export function createSelectableContext<T>(
  name: string,
): readonly [(props: ContextProviderProps<T>) => ReactElement, UseContextSelector<T>] {
  // The context holds a store that never changes, so it never re-renders anyone.
  const Context = createContext<Store<T> | null>(null);
  Context.displayName = name;

  function Provider({ value, children }: ContextProviderProps<T>) {
    const [store] = useState(() => createStore(value));
    // Written during render, not in an effect, so a child rendering in this same
    // pass (such as a new list row) never reads the previous value.
    store.value = value;
    useIsomorphicLayoutEffect(() => store.emit(), [store, value]);

    return createElement(Context.Provider, { value: store }, children);
  }

  function useSelector<R>(
    selector: (value: T) => R,
    isEqual: (previous: R, next: R) => boolean = Object.is,
  ): R {
    const store = useContext(Context);
    if (!store) throw missingProvider(name);

    // Reuse the last result while the value is unchanged, so a selector that
    // builds a new object on each call does not loop.
    const getSnapshot = useMemo(() => {
      const memo: { last?: { value: T; result: R } } = {};

      return () => {
        const { value } = store;
        const { last } = memo;
        if (last && Object.is(last.value, value)) return last.result;

        const next = selector(value);
        const result = last && isEqual(last.result, next) ? last.result : next;
        memo.last = { value, result };
        return result;
      };
    }, [store, selector, isEqual]);

    return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
  }

  return [Provider, useSelector];
}
