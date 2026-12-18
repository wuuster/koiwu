import { act, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useValidation, type ValidationOptions } from './useValidation';

const later = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};

describe('useValidation', () => {
  it('answers a sync check in the same render, with no flicker', () => {
    const { result, rerender } = renderHook(({ v }) => useValidation(v, { validate: (x: string) => (x ? undefined : 'Required') }), { initialProps: { v: '' } });
    expect(result.current).toEqual({ error: 'Required', validating: false, valid: false, failed: false });
    rerender({ v: 'a' });
    expect(result.current).toEqual({ error: undefined, validating: false, valid: true, failed: false });
  });

  it('with no checks, a value is valid', () => {
    expect(renderHook(() => useValidation('x')).result.current).toMatchObject({ valid: true, validating: false });
  });

  it('does nothing while disabled, and is never valid then', () => {
    const validate = vi.fn(() => 'bad');
    const { result } = renderHook(() => useValidation('x', { enabled: false, validate }));
    expect(validate).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ error: undefined, valid: false, validating: false });
  });

  it('waits out the debounce, then shows the async answer for the current value', async () => {
    vi.useFakeTimers();
    const check = vi.fn(async (v: string) => (v === 'taken' ? 'Name taken' : undefined));
    const { result, rerender } = renderHook(({ v }) => useValidation(v, { validateAsync: check, debounce: 100 }), { initialProps: { v: 'taken' } });
    expect(result.current).toMatchObject({ validating: true, valid: false });
    await act(async () => void vi.advanceTimersByTime(99));
    expect(check).not.toHaveBeenCalled();
    await act(async () => void vi.advanceTimersByTime(1));
    expect(result.current).toMatchObject({ error: 'Name taken', validating: false, valid: false });
    rerender({ v: 'free' });
    expect(result.current).toMatchObject({ error: undefined, validating: true }); // the old answer is not shown for a new value
    await act(async () => void vi.advanceTimersByTime(100));
    expect(result.current).toMatchObject({ error: undefined, validating: false, valid: true });
    vi.useRealTimers();
  });

  it('skips the async check when the sync check found something', async () => {
    vi.useFakeTimers();
    const check = vi.fn(async () => undefined);
    const { result } = renderHook(() => useValidation('', { validate: () => 'Required', validateAsync: check }));
    await act(async () => void vi.advanceTimersByTime(1000));
    expect(check).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ error: 'Required', validating: false });
    vi.useRealTimers();
  });

  it('aborts the check for a value that was replaced, and ignores its late answer', async () => {
    vi.useFakeTimers();
    const first = later<string | undefined>();
    const second = later<string | undefined>();
    const signals: AbortSignal[] = [];
    const answers = [first, second];
    const { result, rerender } = renderHook(
      ({ v }) => useValidation(v, { debounce: 10, validateAsync: (_v: string, signal) => (signals.push(signal), (answers.shift() as typeof first).promise) }),
      { initialProps: { v: 'a' } },
    );
    await act(async () => void vi.advanceTimersByTime(10));
    rerender({ v: 'b' });
    expect(signals[0]?.aborted).toBe(true);
    await act(async () => void vi.advanceTimersByTime(10));
    await act(async () => second.resolve('b is bad'));
    await act(async () => first.resolve('a is bad'));
    expect(result.current.error).toBe('b is bad');
    vi.useRealTimers();
  });

  it('treats a check that throws or rejects as a failure, never as valid', async () => {
    vi.useFakeTimers();
    const sync = renderHook(() => useValidation('x', { validate: () => { throw new Error('boom'); }, failureMessage: 'Try again' }));
    expect(sync.result.current).toMatchObject({ error: 'Try again', failed: true, valid: false });

    const rejects = renderHook(() => useValidation('x', { validateAsync: () => Promise.reject(new Error('down')), debounce: 1 }));
    await act(async () => void vi.advanceTimersByTime(5));
    expect(rejects.result.current).toMatchObject({ failed: true, valid: false, validating: false });
    expect(rejects.result.current.error).toMatch(/could not be checked/i);

    const throwsFirst = renderHook(() => useValidation('x', { validateAsync: (): Promise<undefined> => { throw new Error('sync throw'); }, debounce: 1 }));
    await act(async () => void vi.advanceTimersByTime(5));
    expect(throwsFirst.result.current).toMatchObject({ failed: true, valid: false });
    vi.useRealTimers();
  });

  it('cleans up on unmount and works in StrictMode', async () => {
    vi.useFakeTimers();
    let signal!: AbortSignal;
    const options: ValidationOptions<string> = { debounce: 1, validateAsync: (_v, s) => ((signal = s), new Promise(() => {})) };
    const { unmount } = renderHook(() => useValidation('x', options), { wrapper: StrictMode });
    await act(async () => void vi.advanceTimersByTime(5));
    unmount();
    expect(signal.aborted).toBe(true);
    vi.useRealTimers();
  });
});
