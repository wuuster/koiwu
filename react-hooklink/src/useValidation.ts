import { useEffect, useState } from 'react';
import { useEventCallback } from './useEventCallback';

export interface ValidationOptions<T> {
  /** Checked while rendering, so there is never a frame that shows an old answer. Return a message when the value is not acceptable. */
  validate?: (value: T) => string | undefined | void;
  /** Checked after `debounce` milliseconds without a change, and only when `validate` found nothing. Its `signal` is aborted when the value changes. */
  validateAsync?: (value: T, signal: AbortSignal) => Promise<string | undefined | void>;
  /** Milliseconds to wait after the last change before the async check. Default 300. */
  debounce?: number;
  /** Turn checking off, for example until a field has been touched. Default `true`. */
  enabled?: boolean;
  /** Shown when a check throws or rejects. A check that could not run never counts as passing. */
  failureMessage?: string;
}

export interface Validation {
  /** The message for the current value, from whichever check found one. */
  error: string | undefined;
  /** An async check for the current value has not finished. */
  validating: boolean;
  /** Every check has finished and passed. Never true while checking, or while `enabled` is false. */
  valid: boolean;
  /** A check threw or rejected, so `error` is the failure message rather than a verdict. */
  failed: boolean;
}

const clean = (text: unknown) => (typeof text === 'string' && text !== '' ? text : undefined);

/**
 * Checks one value. A message from `validate` skips the async check. An answer for an older
 * value is never shown for a newer one. Pass primitives, or memoize an object value.
 *
 * const { error, validating } = useValidation(name, { validateAsync: (name, signal) => isTaken(name, signal) });
 *
 * @example
 * ```tsx
 * import { useState } from 'react';
 * import { useValidation } from '@koiwu/react-hooklink';
 *
 * async function isTaken(name: string, signal: AbortSignal) {
 *   const response = await fetch(`/api/names/${encodeURIComponent(name)}`, { signal });
 *   return response.ok;
 * }
 *
 * export function Username() {
 *   const [name, setName] = useState('');
 *   const { error, validating } = useValidation(name, {
 *     validate: (value) => (value.length < 3 ? 'Use at least 3 characters' : undefined),
 *     validateAsync: async (value, signal) => ((await isTaken(value, signal)) ? 'That name is taken' : undefined),
 *   });
 *
 *   return (
 *     <label>
 *       Username
 *       <input value={name} onChange={(event) => setName(event.target.value)} aria-invalid={error ? true : undefined} />
 *       <span aria-live="polite">{validating ? 'Checking…' : error}</span>
 *     </label>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useValidation.md
 */
export function useValidation<T>(value: T, options: ValidationOptions<T> = {}): Validation {
  const { enabled = true, debounce = 300, failureMessage = 'This could not be checked. Please try again.' } = options;
  const hasAsync = options.validateAsync !== undefined;
  const runAsync = useEventCallback((current: T, signal: AbortSignal) => options.validateAsync?.(current, signal));

  let syncError: string | undefined;
  let syncFailed = false;
  if (enabled && options.validate) {
    try {
      syncError = clean(options.validate(value));
    } catch {
      syncError = failureMessage;
      syncFailed = true;
    }
  }

  const [answer, setAnswer] = useState<{ value: T; error: string | undefined; failed: boolean }>();

  useEffect(() => {
    if (!enabled || !hasAsync || syncError !== undefined) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      // The wrapper also catches a check that throws before it returns a promise.
      Promise.resolve()
        .then(() => runAsync(value, controller.signal))
        .then(
          (text) => {
            if (!controller.signal.aborted) setAnswer({ value, error: clean(text), failed: false });
          },
          () => {
            if (!controller.signal.aborted) setAnswer({ value, error: failureMessage, failed: true });
          },
        );
    }, debounce);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, enabled, hasAsync, syncError, debounce, failureMessage, runAsync]);

  const answered = answer !== undefined && Object.is(answer.value, value);
  const validating = enabled && hasAsync && syncError === undefined && !answered;
  const error = syncError ?? (answered ? answer.error : undefined);
  return { error, validating, valid: enabled && !validating && error === undefined, failed: syncFailed || (answered && answer.failed) };
}
