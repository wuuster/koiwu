import { useState } from 'react';
import { useInspectable } from './inspect';
import type { HookOptions } from './options';

type Handlers<S> = Record<string, (state: S, ...args: never[]) => S>;

/** One function per handler, taking the arguments that follow `state`. */
export type ReducerActions<H> = {
  [K in keyof H]: H[K] extends (state: never, ...args: infer Args) => unknown
    ? (...args: Args) => void
    : never;
};

/**
 * Builds a reducer hook from plain functions, one per action. Each function
 * takes the state first; anything after it becomes the action's arguments.
 * Call it outside your components.
 *
 * const useCounter = createReducerHook(0, {
 *   add: (count, amount: number) => count + amount,
 * });
 * const [count, actions] = useCounter();
 * actions.add(5);
 *
 * @example
 * ```tsx
 * import { createReducerHook } from '@koiwu/react-hooklink';
 *
 * const useCounter = createReducerHook(0, {
 *   add: (count, amount: number) => count + amount,
 *   reset: () => 0,
 * });
 *
 * export function Counter() {
 *   const [count, actions] = useCounter();
 *
 *   return (
 *     <>
 *       <button onClick={() => actions.add(5)}>{count}</button>
 *       <button onClick={actions.reset}>Reset</button>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/createReducerHook.md
 */
export function createReducerHook<S, H extends Handlers<S>>(initialState: S, handlers: H) {
  return function useCreatedReducer(
    startWith: S = initialState,
    options?: HookOptions,
  ): readonly [S, ReducerActions<H>] {
    const [state, setState] = useState(startWith);
    // Built once, so the actions keep the same identity between renders.
    const [actions] = useState(
      () =>
        Object.fromEntries(
          Object.entries(handlers).map(([name, handler]) => [
            name,
            (...args: never[]) => setState((current) => handler(current, ...args)),
          ]),
        ) as ReducerActions<H>,
    );

    useInspectable('createReducerHook', state, options?.label);

    return [state, actions];
  };
}
