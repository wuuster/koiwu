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
  tried: T | undefined;
  inFlight: Promise<void> | undefined;
  again: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  controller: AbortController | undefined;
}

/**
 * Saves a value a moment after it stops changing. Saves never overlap: a change during a save
 * is sent in one more save once the first ends, with the latest value. A failed save is not
 * retried; the next change tries again. Nothing is saved when the component first renders.
 *
 * const { status } = useAutoSave(draft, (draft, signal) => api.save(draft, signal));
 */
export function useAutoSave<T>(
  value: T,
  save: (value: T, signal: AbortSignal) => void | Promise<void>,
  options: AutoSaveOptions<T> = {},
): AutoSave {
  const { delay = 1000, enabled = true, saveOnUnmount = false } = options;
  const same = useEventCallback(options.isEqual ?? sameData);
  const send = useEventCallback(save);
  const [state, setState] = useState<{ saved: T; saving: boolean; failed: boolean; error: unknown; savedAt: number | undefined }>(() => ({
    saved: 'initialValue' in options ? (options.initialValue as T) : value,
    saving: false,
    failed: false,
    error: undefined,
    savedAt: undefined,
  }));

  const engine = useRef<Engine<T> | null>(null);
  engine.current ??= { saved: state.saved, tried: undefined, inFlight: undefined, again: false, timer: undefined, controller: undefined };
  const latest = useRef(value);
  useIsomorphicLayoutEffect(() => {
    latest.current = value;
  });

  // `force` is asking for a save (`flush`). Without it, the value that was last tried and failed is not tried again: only a change does.
  const run = useEventCallback((force?: boolean): Promise<void> => {
    const e = engine.current as Engine<T>;
    const toSave = latest.current;
    if (same(toSave, e.saved) || (!force && state.failed && same(toSave, e.tried as T))) return Promise.resolve();
    if (e.inFlight) {
      e.again = true;
      return e.inFlight;
    }
    const controller = new AbortController();
    e.controller = controller;
    e.tried = toSave;
    setState((s) => ({ ...s, saving: true }));
    const task = (async () => {
      try {
        // Wait a tick first, so the save is recorded as in flight before the callback runs: a callback that throws before it
        // returns would otherwise finish, and clear the record, before it was made, and leave a finished save looking in flight.
        await null;
        await send(toSave, controller.signal);
        if (controller.signal.aborted) return;
        e.saved = toSave;
        setState({ saved: toSave, saving: false, failed: false, error: undefined, savedAt: Date.now() });
      } catch (error) {
        if (!controller.signal.aborted) setState((s) => ({ ...s, saving: false, failed: true, error }));
      } finally {
        e.inFlight = undefined;
        // One more save for what changed during this one; never a retry of the same value.
        if (!controller.signal.aborted && e.again) {
          e.again = false;
          await run();
        }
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
    if (!same(value, e.tried as T)) e.tried = undefined;
    if (!enabled || same(value, e.saved)) return;
    e.timer = setTimeout(() => void run(), delay);
    return () => clearTimeout(e.timer);
  }, [value, enabled, delay, same, run, state.saved]);

  useEffect(() => {
    const e = engine.current as Engine<T>;
    return () => {
      e.controller?.abort();
      // an async wrapper, so that a callback that throws before it returns cannot break unmounting
      if (saveOnUnmount && !same(latest.current, e.saved)) void (async () => send(latest.current, new AbortController().signal))().catch(() => {});
    };
  }, [saveOnUnmount, same, send]);

  const flush = useEventCallback(async () => {
    const e = engine.current as Engine<T>;
    clearTimeout(e.timer);
    if (e.inFlight) await e.inFlight;
    await run(true);
  });

  const waiting = !same(value, state.saved);
  const status = state.saving ? 'saving' : state.failed ? 'error' : waiting ? 'waiting' : state.savedAt === undefined ? 'idle' : 'saved';
  return { status, error: state.error, savedAt: state.savedAt, flush };
}
