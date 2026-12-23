import { useEffect, useState } from 'react';
import { isEqual as sameData } from './formPath';
import { useEventCallback } from './useEventCallback';

export interface DirtyStateOptions<T> {
  /** What counts as unchanged. Default: the first value this hook sees. */
  initialValue?: T;
  /** Ask the browser to confirm before the page is closed or reloaded while there are unsaved changes. Default `false`. */
  warnOnLeave?: boolean;
  /** How to compare two values. Default: by content for plain objects, lists and dates. */
  isEqual?: (a: T, b: T) => boolean;
}

export interface DirtyState<T> {
  /** The value differs from the saved one. */
  dirty: boolean;
  /** The value that counts as saved. */
  baseline: T;
  /**
   * Counts a value as saved. Pass the value that was actually sent: edits made while the
   * save was running then stay dirty. Without one, the current value counts as saved.
   * Call it as `markClean()`; do not pass it straight to `onClick`, which would hand it the event.
   */
  markClean: (savedValue?: T) => void;
}

/**
 * Whether a value has changed since it was last saved.
 *
 * const { dirty, markClean } = useDirtyState(draft, { warnOnLeave: true });
 *
 * @example
 * ```tsx
 * import { useState } from 'react';
 * import { useDirtyState } from '@koiwu/react-hooklink';
 *
 * export function Notes() {
 *   const [text, setText] = useState('');
 *   const { dirty, markClean } = useDirtyState(text, { warnOnLeave: true });
 *
 *   async function save() {
 *     const sent = text;
 *     await fetch('/api/notes', { method: 'PUT', body: sent });
 *     markClean(sent);
 *   }
 *
 *   return (
 *     <>
 *       <textarea aria-label="Notes" value={text} onChange={(event) => setText(event.target.value)} />
 *       <button onClick={() => void save()} disabled={!dirty}>
 *         Save
 *       </button>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useDirtyState.md
 */
export function useDirtyState<T>(value: T, options: DirtyStateOptions<T> = {}): DirtyState<T> {
  const [baseline, setBaseline] = useState<T>(() => ('initialValue' in options ? (options.initialValue as T) : value));
  const same = options.isEqual ?? sameData;
  const dirty = !same(value, baseline);
  const warn = options.warnOnLeave === true && dirty;

  useEffect(() => {
    if (!warn) return;
    const listener = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Some browsers still need a value to be set before they ask.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', listener);
    return () => window.removeEventListener('beforeunload', listener);
  }, [warn]);

  // `markClean()` and `markClean(undefined)` differ, so the count of arguments is read, not the value.
  const markClean = useEventCallback((...saved: [savedValue?: T]) => setBaseline(() => (saved.length > 0 ? (saved[0] as T) : value)));
  return { dirty, baseline, markClean };
}
