import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createReducerHook } from './createReducerHook';

const useCounter = createReducerHook(0, {
  increment: (count) => count + 1,
  add: (count, amount: number) => count + amount,
  reset: () => 0,
});

describe('createReducerHook', () => {
  it('turns each function into an action', () => {
    const { result } = renderHook(() => useCounter());

    act(() => {
      result.current[1].increment();
      result.current[1].add(5);
    });
    expect(result.current[0]).toBe(6);

    act(() => result.current[1].reset());
    expect(result.current[0]).toBe(0);
  });

  it('accepts a different starting value', () => {
    const { result } = renderHook(() => useCounter(10));

    expect(result.current[0]).toBe(10);
  });

  it('gives each component its own state and stable actions', () => {
    const first = renderHook(() => useCounter());
    const second = renderHook(() => useCounter());
    const actions = first.result.current[1];

    act(() => actions.increment());

    expect(second.result.current[0]).toBe(0);
    expect(first.result.current[1]).toBe(actions);
  });

  it('types the action arguments', () => {
    const { result } = renderHook(() => useCounter());

    // Never called: these lines only have to fail to typecheck.
    const misuse = () => {
      // @ts-expect-error: `add` needs a number
      result.current[1].add('five');
      // @ts-expect-error: there is no `subtract` action
      result.current[1].subtract(1);
    };

    expect(misuse).toBeTypeOf('function');
  });
});
