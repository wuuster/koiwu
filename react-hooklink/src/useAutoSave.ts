import { useEffect, useRef, useState } from 'react';
import { isEqual as sameData } from './formPath';
import { useEventCallback } from './useEventCallback';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

export interface AutoSaveOptions<T> {
  /** Milliseconds to wait after the last change. Default 1000. */
  delay?: number;
  /** Turn saving off. Default `true`. */
  enabled?: boolean;
  /** Save unsaved changes when the component unmounts. Off by default. That save is never aborted. */
  saveOnUnmount?: boolean;
  /** What counts as already saved. Default: the first value this hook sees. */
  initialValue?: T;
  isEqual?: (a: T, b: T) => boolean;
}

export interface AutoSave {
  /** `waiting` has changes not yet sent, `saving` is in flight, `error` means the last save threw. */
  status: 'idle' | 'waiting' | 'saving' | 'saved' | 'error';
  /** What the last save threw. */
  error: unknown;
  /** When the last save finished, as a timestamp. */
  savedAt: number | undefined;
  /** Saves any changes now, after the save in flight, and resolves when that is done. */
  flush: () => Promise<void>;
}

interface Engine<T> {
  saved: T;
  /** The value whose save failed last: it is not sent again until it changes (or `flush` asks). */
  failed?: { value: T; error: unknown };
  inFlight?: Promise<void>;
  again?: boolean;
  timer?: ReturnType<typeof setTimeout>;
  controller?: AbortController;
  /** The component is unmounted: a `flush` still waiting must not send. */
  gone?: boolean;
}

/**
 * Saves a value a moment after it stops changing. Saves never overlap: a change during a save
 * is sent in one more save once the first ends, with the latest value. A failed save is not
 * retried; the next change tries again. Nothing is saved when the component first renders.
 *
 * const { status } = useAutoSave(draft, (draft, signal) => api.save(draft, signal));
 *
 * @example
 * ```tsx
 * import { useState } from 'react';
 * import { useAutoSave } from '@koiwu/react-hooklink';
 *
 * export function Draft() {
 *   const [text, setText] = useState('');
 *   const { status, flush } = useAutoSave(text, async (value, signal) => {
 *     await fetch('/api/draft', { method: 'PUT', body: value, signal });
 *   });
 *
 *   return (
 *     <>
 *       <textarea aria-label="Draft" value={text} onChange={(event) => setText(event.target.value)} />
 *       <p aria-live="polite">{status === 'saving' ? 'Saving…' : status === 'error' ? 'Not saved' : status === 'saved' ? 'Saved' : ''}</p>
 *       <button onClick={() => void flush()}>Save now</button>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useAutoSave.md
 */
export function useAutoSave<T>(
  value: T,
  save: (value: T, signal: AbortSignal) => void | Promise<void>,
  options: AutoSaveOptions<T> = {},
): AutoSave {
  const { delay = 1000, enabled = true, saveOnUnmount } = options;
  const same = useEventCallback(options.isEqual ?? sameData);
  const send = useEventCallback(save);
  const [state, setState] = useState<{ saved: T; saving: boolean; failed?: Engine<T>['failed']; savedAt?: number }>(() => ({
    saved: 'initialValue' in options ? (options.initialValue as T) : value,
    saving: false,
  }));

  const engine = useRef<Engine<T> | null>(null);
  engine.current ??= { saved: state.saved };
  const live = useRef({ value, enabled, saveOnUnmount });
  useIsomorphicLayoutEffect(() => {
    live.current = { value, enabled, saveOnUnmount };
  });

  // `force` is asking for a save (`flush`). Without it, the value that was last tried and failed is not tried again: only a change does.
  const run = useEventCallback(async (force?: boolean): Promise<void> => {
    const e = engine.current as Engine<T>;
    const toSave = live.current.value;
    if (same(toSave, e.saved) || (!force && e.failed && same(toSave, e.failed.value))) return;
    if (e.inFlight) {
      e.again = true;
      return e.inFlight;
    }
    const controller = new AbortController();
    e.controller = controller;
    e.again = false;
    setState((s) => ({ ...s, saving: true }));
    const task = (async () => {
      try {
        // Wait a tick first, so the save is recorded as in flight before the callback runs: a callback that throws before it
        // returns would otherwise finish, and clear the record, before it was made, and leave a finished save looking in flight.
        await null;
        // unmounted in that tick: the save on unmount is the one that goes
        if (controller.signal.aborted) return;
        await send(toSave, controller.signal);
        if (controller.signal.aborted) return;
        e.saved = toSave;
        e.failed = undefined;
        setState({ saved: toSave, saving: false, savedAt: Date.now() });
      } catch (error) {
        if (!controller.signal.aborted) {
          e.failed = { value: toSave, error };
          setState((s) => ({ ...s, saving: false, failed: e.failed }));
        }
      } finally {
        e.inFlight = undefined;
        // One more save for what changed during this one, if saving is still on; never a retry of the value that failed.
        if (!controller.signal.aborted && e.again && live.current.enabled) await run();
      }
    })();
    e.inFlight = task;
    return task;
  });

  // `state.saved` is a dependency so that, when a save finishes, the value is compared with what is now saved: a change back
  // to the earlier value during a save looked unchanged at the time, and is saved once the save ends.
  useEffect(() => {
    const e = engine.current as Engine<T>;
    // a changed value is a new one to try, even if it was changed back to the one that failed
    if (e.failed && !same(value, e.failed.value)) e.failed = undefined;
    if (!enabled || same(value, e.saved)) return;
    e.timer = setTimeout(() => void run(), delay);
    return () => clearTimeout(e.timer);
  }, [value, enabled, delay, same, run, state.saved]);

  useEffect(() => {
    const e = engine.current as Engine<T>;
    e.gone = false;
    return () => {
      e.gone = true;
      e.controller?.abort();
      // an async wrapper, so that a callback that throws before it returns cannot break unmounting
      // only what is true when the component goes counts: turning the option off earlier must not save
      if (live.current.saveOnUnmount && live.current.enabled && !(e.failed && same(live.current.value, e.failed.value)) && !same(live.current.value, e.saved)) void (async () => send(live.current.value, new AbortController().signal))().catch(() => {});
    };
  }, [same, send]);

  const flush = useEventCallback(async () => {
    const e = engine.current as Engine<T>;
    clearTimeout(e.timer);
    if (e.inFlight) {
      await e.inFlight;
      // unmounted while waiting: the save on unmount is the one that goes
      if (e.gone) return;
    }
    await run(true);
  });

  const waiting = !same(value, state.saved);
  const status = state.saving ? 'saving' : state.failed ? 'error' : waiting ? 'waiting' : state.savedAt === undefined ? 'idle' : 'saved';
  return { status, error: state.failed?.error, savedAt: state.savedAt, flush };
}
