import { useCallback, useState } from 'react';
import { useInspectable } from './inspect';
import type { HookOptions } from './options';
import { useEventCallback } from './useEventCallback';
import { useRefState } from './useStateRef';

export type AsyncAction<S, A, R = unknown> = (
  dispatch: AsyncDispatch<S, A>,
  getState: () => S,
) => Promise<R>;

export interface AsyncDispatch<S, A> {
  <R>(action: AsyncAction<S, A, R>): Promise<R>;
  (action: A): void;
}

/**
 * Like `useReducer`, but `dispatch` also accepts an async function, which can
 * dispatch more actions and read the latest state. The reducer stays pure.
 * The third value is `true` while any async action is running.
 *
 * dispatch(async (dispatch, getState) => {
 *   const user = await fetchUser(getState().id);
 *   dispatch({ type: 'loaded', user });
 * });
 *
 * @example
 * ```tsx
 * import { useAsyncReducer } from '@koiwu/react-hooklink';
 *
 * type State = { name: string };
 * type Action = { type: 'loaded'; name: string };
 *
 * const reducer = (state: State, action: Action): State => ({ ...state, name: action.name });
 *
 * export function Account() {
 *   const [state, dispatch, pending] = useAsyncReducer(reducer, { name: '' });
 *
 *   const load = () =>
 *     dispatch(async (dispatch) => {
 *       const response = await fetch('/api/me');
 *       const { name } = (await response.json()) as State;
 *       dispatch({ type: 'loaded', name });
 *     });
 *
 *   return (
 *     <button onClick={load} disabled={pending}>
 *       {state.name || 'Load'}
 *     </button>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useAsyncReducer.md
 */
export function useAsyncReducer<S, A>(
  reducer: (state: S, action: A) => S,
  initialState: S | (() => S),
  options?: HookOptions,
): readonly [S, AsyncDispatch<S, A>, boolean] {
  const [state, setState, stateRef] = useRefState(initialState);
  const [running, setRunning] = useState(0);
  const reduce = useEventCallback(reducer);

  const getState = useCallback(() => stateRef.current, [stateRef]);

  const dispatch = useCallback(
    function dispatch(action: A | AsyncAction<S, A>): Promise<unknown> | void {
      if (typeof action !== 'function') {
        setState((current) => reduce(current, action));
        return;
      }

      const task = action as AsyncAction<S, A>;
      setRunning((count) => count + 1);
      // `finally` returns the same result or error, so the caller still sees it.
      return new Promise((resolve) =>
        resolve(task(dispatch as AsyncDispatch<S, A>, getState)),
      ).finally(() => setRunning((count) => count - 1));
    },
    [setState, reduce, getState],
  ) as AsyncDispatch<S, A>;

  useInspectable('useAsyncReducer', state, options?.label);

  return [state, dispatch, running > 0];
}
