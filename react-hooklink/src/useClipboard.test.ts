import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useClipboard } from './useClipboard';

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const clipboard = (writeText: (text: string) => Promise<void>) =>
  Object.defineProperty(window.navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });

describe('useClipboard', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('reports a copy, then resets, restarting the wait on each copy', async () => {
    const writeText = vi.fn(async () => {});
    clipboard(writeText);
    const { result } = renderHook(() => useClipboard(1000));

    await act(async () => void (await result.current.copy('hello')));
    expect(writeText).toHaveBeenCalledWith('hello');
    expect(result.current.copied).toBe(true);

    advance(800);
    await act(async () => void (await result.current.copy('again')));
    advance(800);
    expect(result.current.copied).toBe(true);
    advance(200);
    expect(result.current.copied).toBe(false);
  });

  it('shows the latest copy, whatever order they finish in', async () => {
    const pending: { resolve: () => void; reject: (error: Error) => void }[] = [];
    clipboard(() => new Promise((resolve, reject) => pending.push({ resolve, reject })));
    const { result } = renderHook(() => useClipboard());

    let older: Promise<boolean> | undefined;
    await act(async () => {
      older = result.current.copy('one');
      void result.current.copy('two');
      pending[1]!.resolve();
    });
    await act(async () => pending[0]!.reject(new Error('late')));

    expect(result.current).toMatchObject({ copied: true, error: undefined });
    await expect(older).resolves.toBe(false);
  });

  it('reports a failure', async () => {
    const denied = new Error('denied');
    clipboard(() => Promise.reject(denied));
    const { result } = renderHook(() => useClipboard());

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.copy('hello');
    });

    expect(ok).toBe(false);
    expect(result.current).toMatchObject({ copied: false, error: denied });
  });
});
