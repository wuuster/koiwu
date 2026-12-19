import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useMultiStepForm } from './useMultiStepForm';

const steps = ['account', 'payment', 'review'] as const;

describe('useMultiStepForm', () => {
  it('starts at the first step, or at the one asked for', () => {
    const first = renderHook(() => useMultiStepForm(steps)).result.current;
    expect(first).toMatchObject({ step: 'account', index: 0, count: 3, isFirst: true, isLast: false, completed: [] });
    expect(renderHook(() => useMultiStepForm(steps, { initialStep: 'payment' })).result.current.step).toBe('payment');
    expect(renderHook(() => useMultiStepForm(steps, { initialStep: 'nope' as never })).result.current.step).toBe('account');
  });

  it('moves forward after the check passes and back at once', async () => {
    const validateStep = vi.fn().mockResolvedValue(true);
    const { result } = renderHook(() => useMultiStepForm(steps, { validateStep }));
    let moved: boolean | undefined;
    await act(async () => void (moved = await result.current.next()));
    expect(moved).toBe(true);
    expect(validateStep).toHaveBeenCalledWith('account', 0);
    expect(result.current).toMatchObject({ step: 'payment', completed: ['account'] });
    act(() => result.current.back());
    expect(result.current).toMatchObject({ step: 'account', isFirst: true });
    act(() => result.current.back()); // already first
    expect(result.current.index).toBe(0);
  });

  it('stays when the check says no, throws, or rejects', async () => {
    for (const validateStep of [() => false, () => Promise.resolve(false), () => { throw new Error('x'); }, () => Promise.reject(new Error('x'))]) {
      const { result } = renderHook(() => useMultiStepForm(steps, { validateStep }));
      let moved: boolean | undefined;
      await act(async () => void (moved = await result.current.next()));
      expect(moved).toBe(false);
      expect(result.current).toMatchObject({ step: 'account', completed: [], checking: false });
    }
  });

  it('moves with no check at all', async () => {
    const { result } = renderHook(() => useMultiStepForm(steps));
    await act(async () => void (await result.current.next()));
    expect(result.current.step).toBe('payment');
  });

  it('ignores a second request while a step is being checked', async () => {
    let finish!: (ok: boolean) => void;
    const validateStep = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useMultiStepForm(steps, { validateStep }));
    let second: boolean | undefined;
    await act(async () => {
      void result.current.next();
      second = await result.current.next();
    });
    expect(second).toBe(false);
    expect(result.current.checking).toBe(true);
    expect(validateStep).toHaveBeenCalledTimes(1);
    await act(async () => finish(true));
    expect(result.current).toMatchObject({ step: 'payment', checking: false });
  });

  it('checks the last step and stays on it, marking it completed', async () => {
    const { result } = renderHook(() => useMultiStepForm(steps, { initialStep: 'review', validateStep: () => true }));
    let moved: boolean | undefined;
    await act(async () => void (moved = await result.current.next()));
    expect(moved).toBe(false);
    expect(result.current).toMatchObject({ step: 'review', isLast: true, completed: ['review'] });
  });

  it('goTo goes back at once, and ignores unknown steps', async () => {
    const { result } = renderHook(() => useMultiStepForm(steps, { initialStep: 'review', validateStep: () => true }));
    let moved: boolean | undefined;
    await act(async () => void (moved = await result.current.goTo('account')));
    expect(moved).toBe(true);
    expect(result.current.step).toBe('account');
    await act(async () => void (moved = await result.current.goTo('nope' as never)));
    expect(moved).toBe(false);
    expect(result.current.step).toBe('account');
  });

  it('goTo forward checks every step on the way, in order', async () => {
    const seen: string[] = [];
    const { result } = renderHook(() => useMultiStepForm(steps, { validateStep: (step) => (seen.push(step), true) }));
    let moved: boolean | undefined;
    await act(async () => void (moved = await result.current.goTo('review')));
    expect(moved).toBe(true);
    expect(seen).toEqual(['account', 'payment']);
    expect(result.current).toMatchObject({ step: 'review', completed: ['account', 'payment'] });
  });

  it('goTo forward stops at the first step that says no, and stays on it', async () => {
    const { result } = renderHook(() => useMultiStepForm(steps, { validateStep: (step) => step !== 'payment' }));
    let moved: boolean | undefined;
    await act(async () => void (moved = await result.current.goTo('review')));
    expect(moved).toBe(false);
    expect(result.current).toMatchObject({ step: 'payment', completed: ['account'] });
  });

  it('does not set state after unmount', async () => {
    let finish!: (ok: boolean) => void;
    const { result, unmount } = renderHook(() => useMultiStepForm(steps, { validateStep: () => new Promise<boolean>((resolve) => (finish = resolve)) }));
    let moved: boolean | undefined;
    const pending = result.current.next().then((value) => (moved = value));
    unmount();
    finish(true);
    await pending;
    expect(moved).toBe(false);
  });

  it('HL-111: going back while a step is being checked is not undone when the check ends', async () => {
    let finish!: (ok: boolean) => void;
    const validateStep = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useMultiStepForm(steps, { initialStep: 'payment', validateStep }));
    let pending!: Promise<boolean>;
    act(() => void (pending = result.current.next()));
    expect(result.current.checking).toBe(true);
    act(() => result.current.back());
    expect(result.current).toMatchObject({ step: 'account', checking: false });
    let moved: boolean | undefined;
    await act(async () => {
      finish(true);
      moved = await pending;
    });
    expect(moved).toBe(false);
    expect(result.current).toMatchObject({ step: 'account', checking: false, completed: [] });
  });

  it('HL-111: the same for goTo backwards, and the new request is not blocked by the old check', async () => {
    const finishes: Array<(ok: boolean) => void> = [];
    const validateStep = vi.fn(() => new Promise<boolean>((resolve) => finishes.push(resolve)));
    const { result } = renderHook(() => useMultiStepForm(steps, { initialStep: 'payment', validateStep }));
    let first!: Promise<boolean>;
    act(() => void (first = result.current.next()));
    await act(async () => void (await result.current.goTo('account')));
    expect(result.current.step).toBe('account');
    let second!: Promise<boolean>;
    act(() => void (second = result.current.next())); // a new request starts at once
    expect(validateStep).toHaveBeenCalledTimes(2);
    await act(async () => finishes[0]!(true)); // the old check ends: nothing happens
    expect(result.current.step).toBe('account');
    expect(result.current.checking).toBe(true); // the new check is still going
    await act(async () => finishes[1]!(true));
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect(result.current).toMatchObject({ step: 'payment', completed: ['account'] });
  });

  it('HL-111: asking for the step it is on, or going back from the first step, does not cancel a check', async () => {
    let finish!: (ok: boolean) => void;
    const validateStep = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useMultiStepForm(steps, { validateStep }));
    act(() => void result.current.next());
    act(() => result.current.back()); // already the first
    await act(async () => void (await result.current.goTo('account'))); // the step it is on
    expect(result.current.checking).toBe(true);
    await act(async () => finish(true));
    expect(result.current.step).toBe('payment');
  });
});

describe('useMultiStepForm, round 4 (HL-119)', () => {
  it('HL-119: going back while a step is being checked stops the later steps from being checked', async () => {
    let answer!: (ok: boolean) => void;
    const gate = new Promise<boolean>((r) => (answer = r));
    const seen: string[] = [];
    const four = ['one', 'two', 'three', 'four'] as const;
    const { result } = renderHook(() =>
      useMultiStepForm(four, {
        initialStep: 'two',
        validateStep: async (step) => {
          seen.push(step);
          return gate;
        },
      }),
    );
    let moved!: Promise<boolean>;
    act(() => {
      moved = result.current.goTo('four');
    });
    act(() => result.current.back());
    await act(async () => {
      answer(true);
      expect(await moved).toBe(false);
    });
    expect(seen).toEqual(['two']);
    expect(result.current.step).toBe('one');
  });
});
