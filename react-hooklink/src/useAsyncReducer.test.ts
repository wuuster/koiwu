import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAsyncReducer } from './useAsyncReducer';

interface State {
  count: number;
  status: string;
}

type Action = { type: 'add'; by: number } | { type: 'status'; status: string };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'add':
      return { ...state, count: state.count + action.by };
    case 'status':
      return { ...state, status: action.status };
  }
}

const initial: State = { count: 0, status: 'idle' };

function deferred() {
  let resolve!: (value: number) => void;
  const promise = new Promise<number>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('useAsyncReducer', () => {
  it('handles plain actions like useReducer', () => {
    const { result } = renderHook(() => useAsyncReducer(reducer, initial));

    act(() => {
      result.current[1]({ type: 'add', by: 2 });
      result.current[1]({ type: 'add', by: 3 });
    });

    expect(result.current[0].count).toBe(5);
    expect(result.current[2]).toBe(false);
  });

  it('runs an async action that dispatches and reads the latest state', async () => {
    const gate = deferred();
    const { result } = renderHook(() => useAsyncReducer(reducer, initial));
    let seen: State | undefined;
    let done!: Promise<string>;

    act(() => {
      done = result.current[1](async (dispatch, getState) => {
        dispatch({ type: 'status', status: 'loading' });
        seen = getState();
        dispatch({ type: 'add', by: await gate.promise });
        return 'finished';
      });
    });

    expect(seen).toEqual({ count: 0, status: 'loading' });
    expect(result.current[0].status).toBe('loading');
    expect(result.current[2]).toBe(true);

    await act(async () => {
      gate.resolve(5);
      await done;
    });

    await expect(done).resolves.toBe('finished');
    expect(result.current[0].count).toBe(5);
    expect(result.current[2]).toBe(false);
  });

  it('stays pending until every async action has finished', async () => {
    const first = deferred();
    const second = deferred();
    const { result } = renderHook(() => useAsyncReducer(reducer, initial));

    act(() => {
      void result.current[1](() => first.promise);
      void result.current[1](() => second.promise);
    });
    await act(async () => first.resolve(1));
    expect(result.current[2]).toBe(true);

    await act(async () => second.resolve(2));
    expect(result.current[2]).toBe(false);
  });

  it('passes errors to the caller and stops being pending', async () => {
    const { result } = renderHook(() => useAsyncReducer(reducer, initial));

    await act(async () => {
      const failing = result.current[1](async () => {
        throw new Error('nope');
      });
      await expect(failing).rejects.toThrow('nope');
    });

    expect(result.current[2]).toBe(false);
  });
});
