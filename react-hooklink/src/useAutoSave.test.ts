import { act, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAutoSave } from './useAutoSave';

const later = () => {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe('useAutoSave', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('saves nothing on the first render, and nothing when the value is unchanged', async () => {
    const save = vi.fn();
    const { result } = renderHook(() => useAutoSave('a', save, { delay: 100 }));
    await tick(1000);
    expect(save).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');
  });

  it('saves the latest value once, a moment after changes stop', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { result, rerender } = renderHook(({ v }) => useAutoSave(v, save, { delay: 100 }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    expect(result.current.status).toBe('waiting');
    await tick(60);
    rerender({ v: 'c' });
    await tick(60);
    expect(save).not.toHaveBeenCalled();
    await tick(40);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('c', expect.any(AbortSignal));
    expect(result.current.status).toBe('saved');
    expect(result.current.savedAt).toBeTypeOf('number');
  });

  it('never overlaps saves: a change during a save is sent once, after it, with the latest value', async () => {
    const first = later();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined);
    const { result, rerender } = renderHook(({ v }) => useAutoSave(v, save, { delay: 10 }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    await tick(10);
    expect(result.current.status).toBe('saving');
    rerender({ v: 'c' });
    rerender({ v: 'd' });
    await tick(50);
    expect(save).toHaveBeenCalledTimes(1); // the second waits for the first
    await act(async () => first.resolve());
    await tick(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith('d', expect.any(AbortSignal));
  });

  it('reports a failed save and does not retry it by itself; the next change tries again', async () => {
    const failure = new Error('offline');
    const save = vi.fn().mockRejectedValueOnce(failure).mockResolvedValue(undefined);
    const { result, rerender } = renderHook(({ v }) => useAutoSave(v, save, { delay: 10 }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    await tick(10);
    expect(result.current).toMatchObject({ status: 'error', error: failure });
    await tick(5000);
    expect(save).toHaveBeenCalledTimes(1);
    rerender({ v: 'c' });
    await tick(10);
    expect(save).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('saved');
  });

  it('does nothing while disabled', async () => {
    const save = vi.fn();
    const { rerender } = renderHook(({ v }) => useAutoSave(v, save, { delay: 10, enabled: false }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    await tick(100);
    expect(save).not.toHaveBeenCalled();
  });

  it('takes what counts as already saved', async () => {
    const save = vi.fn();
    renderHook(() => useAutoSave('a', save, { delay: 10, initialValue: 'old' }));
    await tick(10);
    expect(save).toHaveBeenCalledWith('a', expect.any(AbortSignal));
  });

  it('flush() saves now, after the save in flight', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { result, rerender } = renderHook(({ v }) => useAutoSave(v, save, { delay: 10_000 }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    await act(async () => void (await result.current.flush()));
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => void (await result.current.flush())); // nothing new
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('aborts the save in flight when it unmounts, and does not save again', async () => {
    let signal!: AbortSignal;
    const save = vi.fn((_v: string, s: AbortSignal) => ((signal = s), new Promise<void>(() => {})));
    const { rerender, unmount } = renderHook(({ v }) => useAutoSave(v, save, { delay: 10 }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    await tick(10);
    unmount();
    expect(signal.aborted).toBe(true);
    await tick(1000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('saves unsaved changes on unmount only when asked, with a signal nobody aborts', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const off = renderHook(({ v }) => useAutoSave(v, save, { delay: 10_000 }), { initialProps: { v: 'a' } });
    off.rerender({ v: 'b' });
    off.unmount();
    expect(save).not.toHaveBeenCalled();

    const on = renderHook(({ v }) => useAutoSave(v, save, { delay: 10_000, saveOnUnmount: true }), { initialProps: { v: 'a' } });
    on.rerender({ v: 'b' });
    on.unmount();
    expect(save).toHaveBeenCalledTimes(1);
    expect((save.mock.calls[0]?.[1] as AbortSignal).aborted).toBe(false);

    const failing = vi.fn(() => Promise.reject(new Error('x')));
    const quiet = renderHook(({ v }) => useAutoSave(v, failing, { delay: 10_000, saveOnUnmount: true }), { initialProps: { v: 'a' } });
    quiet.rerender({ v: 'b' });
    expect(() => quiet.unmount()).not.toThrow();
    await tick(0);
  });

  it('works in StrictMode', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { rerender } = renderHook(({ v }) => useAutoSave(v, save, { delay: 10 }), { initialProps: { v: 'a' }, wrapper: StrictMode });
    await tick(100);
    expect(save).not.toHaveBeenCalled();
    rerender({ v: 'b' });
    await tick(10);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('HL-80: a change back to the saved value during a save is saved after it, so the server ends with what is shown', async () => {
    const gate = later();
    const server: string[] = [];
    const save = vi.fn(async (v: string) => {
      if (save.mock.calls.length === 1) await gate.promise;
      server.push(v);
    });
    const { result, rerender } = renderHook(({ v }: { v: string }) => useAutoSave(v, save, { delay: 100 }), { initialProps: { v: 'A' } });
    rerender({ v: 'B' });
    await tick(150);
    expect(save).toHaveBeenCalledTimes(1); // B is on its way
    rerender({ v: 'A' }); // changed back while it was out
    await tick(150);
    await act(async () => gate.resolve());
    await tick(500);
    expect(server).toEqual(['B', 'A']);
    expect(result.current.status).toBe('saved');
  });

  it('HL-83: a save callback that throws before it returns a promise does not stop later saves', async () => {
    let calls = 0;
    const save = vi.fn((): Promise<void> => {
      calls++;
      if (calls === 1) throw new Error('sync boom');
      return Promise.resolve();
    });
    const { result, rerender } = renderHook(({ v }: { v: string }) => useAutoSave(v, save, { delay: 100 }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    await tick(150);
    expect(result.current.status).toBe('error');
    rerender({ v: 'c' });
    await tick(150);
    expect(save).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('saved');
    await act(async () => void (await result.current.flush()));
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('HL-83: a save on unmount that throws at once does not break unmounting', async () => {
    const save = vi.fn((): void => {
      throw new Error('sync boom');
    });
    const { rerender, unmount } = renderHook(({ v }: { v: string }) => useAutoSave(v, save, { delay: 1000, saveOnUnmount: true }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    expect(() => unmount()).not.toThrow();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('HL-101: a value that failed is not sent again by itself, however the failure came about', async () => {
    // a save of "b" is in flight; "c" is waiting behind it. "b" saves, then "c" is sent at once and fails.
    const first = later();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockRejectedValue(new Error('no'));
    const { result, rerender } = renderHook(({ v }) => useAutoSave(v, save, { delay: 100 }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    await tick(100);
    rerender({ v: 'c' });
    await tick(100); // "c" is due but "b" is still being saved
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => first.resolve());
    await tick(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith('c', expect.any(AbortSignal));
    expect(result.current.status).toBe('error');
    await tick(5000);
    expect(save, 'no second try of the value that failed').toHaveBeenCalledTimes(2);
    // a change tries again, and so does asking for it
    rerender({ v: 'd' });
    await tick(100);
    expect(save).toHaveBeenCalledTimes(3);
    await act(async () => void (await result.current.flush().catch(() => undefined)));
    expect(save).toHaveBeenCalledTimes(4);
  });

  it('HL-101: turning saving off and on, or changing the delay, does not send a value that failed', async () => {
    const save = vi.fn().mockRejectedValue(new Error('no'));
    const { rerender } = renderHook(({ v, enabled, delay }) => useAutoSave(v, save, { delay, enabled }), { initialProps: { v: 'a', enabled: true, delay: 100 } });
    rerender({ v: 'b', enabled: true, delay: 100 });
    await tick(100);
    expect(save).toHaveBeenCalledTimes(1);
    rerender({ v: 'b', enabled: false, delay: 100 });
    rerender({ v: 'b', enabled: true, delay: 100 });
    rerender({ v: 'b', enabled: true, delay: 300 });
    await tick(5000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('HL-101: a value changed back to the one that failed is a change, and is tried', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValue(undefined);
    const { result, rerender } = renderHook(({ v }) => useAutoSave(v, save, { delay: 100 }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    await tick(100);
    expect(result.current.status).toBe('error');
    rerender({ v: 'c' });
    rerender({ v: 'b' }); // before "c" was sent
    await tick(100);
    expect(save).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('saved');
  });

  it('HL-109: a comparator that reads its arguments is never called with nothing', async () => {
    const isEqual = vi.fn((a: { id: number }, b: { id: number }) => a.id === b.id);
    const save = vi.fn().mockResolvedValue(undefined);
    const { rerender } = renderHook(({ v }) => useAutoSave(v, save, { delay: 100, isEqual }), { initialProps: { v: { id: 1 } } });
    rerender({ v: { id: 2 } });
    await tick(100);
    expect(save).toHaveBeenCalledTimes(1);
    expect(isEqual.mock.calls.every(([a, b]) => a !== undefined && b !== undefined)).toBe(true);
  });

  it('HL-109: a change queued behind a save is not sent if saving was turned off meanwhile', async () => {
    const first = later();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined);
    const { rerender } = renderHook(({ v, enabled }) => useAutoSave(v, save, { delay: 100, enabled }), { initialProps: { v: 'a', enabled: true } });
    rerender({ v: 'b', enabled: true });
    await tick(100); // "b" is in flight
    rerender({ v: 'c', enabled: true });
    await tick(100); // "c" is due and waits for "b"
    rerender({ v: 'c', enabled: false });
    await act(async () => first.resolve());
    await tick(5000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('HL-109: a value that was due again during its own save is not sent again when that save fails', async () => {
    const first = later();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined);
    const { rerender, result } = renderHook(({ v, delay }) => useAutoSave(v, save, { delay }), { initialProps: { v: 'a', delay: 100 } });
    rerender({ v: 'b', delay: 100 });
    await tick(100); // "b" is in flight
    rerender({ v: 'b', delay: 200 }); // the timer is set again, and falls due while "b" is still being saved
    await tick(200);
    await act(async () => first.reject(new Error('no')));
    await tick(5000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('error');
  });

  it('HL-109: nothing is saved on unmount while saving is off', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { rerender, unmount } = renderHook(({ v }) => useAutoSave(v, save, { delay: 100, enabled: false, saveOnUnmount: true }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    unmount();
    await tick(100);
    expect(save).not.toHaveBeenCalled();
  });

  it('HL-109 (sweep): a value that failed is not sent again by the save on unmount', async () => {
    const save = vi.fn().mockRejectedValue(new Error('no'));
    const { rerender, unmount } = renderHook(({ v }) => useAutoSave(v, save, { delay: 100, saveOnUnmount: true }), { initialProps: { v: 'a' } });
    rerender({ v: 'b' });
    await tick(100);
    expect(save).toHaveBeenCalledTimes(1);
    unmount();
    await tick(5000);
    expect(save).toHaveBeenCalledTimes(1);
  });
});

describe('useAutoSave, round 4 (HL-117, HL-118)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('HL-117: turning saveOnUnmount off while the component stays does not save', async () => {
    const save = vi.fn();
    const { rerender } = renderHook(({ v, exit }) => useAutoSave(v, save, { saveOnUnmount: exit, delay: 500 }), { initialProps: { v: 'A', exit: true } });
    rerender({ v: 'B', exit: true });
    rerender({ v: 'B', exit: false });
    await tick(50);
    expect(save).not.toHaveBeenCalled();
  });

  it('HL-117: the option as it is when the component goes decides, in both directions', () => {
    const save = vi.fn();
    // (tests run in StrictMode, whose simulated unmount is a real one for this hook: calls made while mounting are cleared)
    const off = renderHook(({ exit }) => useAutoSave('B', save, { saveOnUnmount: exit, initialValue: 'A' }), { initialProps: { exit: true } });
    save.mockClear();
    off.rerender({ exit: false });
    off.unmount();
    expect(save).not.toHaveBeenCalled();
    const on = renderHook(({ exit }) => useAutoSave('B', save, { saveOnUnmount: exit, initialValue: 'A' }), { initialProps: { exit: false } });
    save.mockClear();
    on.rerender({ exit: true });
    on.unmount();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('HL-118: a failure that arrives after the value changed does not stop the newer value being saved on unmount', async () => {
    const failure = later();
    const sent: string[] = [];
    const hook = renderHook(
      (v: string) =>
        useAutoSave(
          v,
          async (s) => {
            sent.push(s);
            if (s === 'B') await failure.promise;
          },
          { saveOnUnmount: true, delay: 10 },
        ),
      { initialProps: 'A' },
    );
    hook.rerender('B');
    await tick(20);
    hook.rerender('C');
    await act(async () => failure.reject(new Error('late')));
    hook.unmount();
    expect(sent).toEqual(['B', 'C']);
  });
});

describe('useAutoSave, round 5 (HL-127, HL-128)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('HL-127: a flush that is followed at once by unmount sends the value once', async () => {
    const save = vi.fn();
    const hook = renderHook((v: string) => useAutoSave(v, save, { saveOnUnmount: true }), { initialProps: 'a' });
    hook.rerender('b');
    save.mockClear();
    let done!: Promise<void>;
    act(() => {
      done = hook.result.current.flush();
      hook.unmount();
    });
    await done;
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('HL-128: an explicit flush saves even while enabled is off, and nothing else does', async () => {
    const save = vi.fn();
    const hook = renderHook((v: string) => useAutoSave(v, save, { enabled: false, delay: 10 }), { initialProps: 'a' });
    hook.rerender('b');
    await tick(100);
    expect(save).not.toHaveBeenCalled();
    await act(async () => {
      await hook.result.current.flush();
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![0]).toBe('b');
  });
});

describe('useAutoSave, round 6 (HL-135)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each([true, false])('HL-135: a flush waiting behind a save does not send again after unmount (saveOnUnmount %s)', async (saveOnUnmount) => {
    const wait = later();
    const sent: string[] = [];
    const hook = renderHook(
      (v: string) =>
        useAutoSave(
          v,
          async (s) => {
            sent.push(s);
            if (s === 'B') await wait.promise;
          },
          { saveOnUnmount, delay: 10 },
        ),
      { initialProps: 'A' },
    );
    hook.rerender('B');
    await tick(50);
    hook.rerender('C');
    const done = hook.result.current.flush();
    hook.unmount();
    wait.resolve();
    await done;
    expect(sent).toEqual(saveOnUnmount ? ['B', 'C'] : ['B']);
  });
});
