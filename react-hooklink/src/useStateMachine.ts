import { useCallback, useState } from 'react';
import { useInspectable } from './inspect';
import type { HookOptions } from './options';

type States<T> = Record<keyof T, Partial<Record<string, keyof T & string>>>;

type EventName<T> = { [K in keyof T]: keyof T[K] & string }[keyof T];

export interface StateMachine<T> {
  state: keyof T & string;
  /** Moves on, if the current state handles `event`. Otherwise does nothing. */
  send: (event: EventName<T>) => void;
  /** Whether the current state handles `event`. */
  can: (event: EventName<T>) => boolean;
  /** Returns to the initial state. */
  reset: () => void;
}

// Own keys only, so an event named `toString` is not found on every state.
const handles = (transitions: object, event: string) =>
  Object.prototype.hasOwnProperty.call(transitions, event);

/**
 * State that changes only along the transitions you list. The definition is read
 * once, on mount. If you declare it outside the component, add `as const`.
 *
 * const door = useStateMachine({
 *   initial: 'closed',
 *   states: { closed: { open: 'opened' }, opened: { close: 'closed' } },
 * });
 * door.send('open');
 *
 * @example
 * ```tsx
 * import { useStateMachine } from '@koiwu/react-hooklink';
 *
 *
 * export function Upload() {
 *   const upload = useStateMachine({
 *     initial: 'idle',
 *     states: {
 *       idle: { start: 'sending' },
 *       sending: { finish: 'done', fail: 'idle' },
 *       done: {},
 *     },
 *   });
 *
 *   return (
 *     <button disabled={!upload.can('start')} onClick={() => upload.send('start')}>
 *       {upload.state}
 *     </button>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useStateMachine.md
 */
export function useStateMachine<const T extends States<T>>(
  definition: { readonly initial: keyof T & string; readonly states: T },
  options?: HookOptions,
): StateMachine<T> {
  const [machine] = useState(definition);
  const [state, setState] = useState<keyof T & string>(machine.initial);

  const send = useCallback(
    (event: EventName<T>) => {
      setState((current) => {
        const transitions: Partial<Record<string, keyof T & string>> = machine.states[current];
        return handles(transitions, event) ? (transitions[event] ?? current) : current;
      });
    },
    [machine],
  );
  const can = useCallback(
    (event: EventName<T>) => handles(machine.states[state], event),
    [machine, state],
  );
  const reset = useCallback(() => setState(() => machine.initial), [machine]);

  useInspectable('useStateMachine', state, options?.label);

  return { state, send, can, reset };
}
