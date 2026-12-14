import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useGlobalState } from './useGlobalState';

// The store outlives each test, so every test uses its own key.
describe('useGlobalState', () => {
  it('shares one value between components', () => {
    const first = renderHook(() => useGlobalState('shared', 0));
    const second = renderHook(() => useGlobalState('shared', 0));

    act(() => first.result.current[1](1));
    act(() => second.result.current[1]((current) => current + 1));

    expect(first.result.current[0]).toBe(2);
    expect(second.result.current[0]).toBe(2);
  });

  it('keeps different keys apart', () => {
    const left = renderHook(() => useGlobalState('left', 'l'));
    const right = renderHook(() => useGlobalState('right', 'r'));

    act(() => left.result.current[1]('changed'));

    expect(right.result.current[0]).toBe('r');
  });

  it('lets the first initial value win', () => {
    renderHook(() => useGlobalState('first-wins', 'a'));
    const second = renderHook(() => useGlobalState('first-wins', 'b'));

    expect(second.result.current[0]).toBe('a');
  });

  it('keeps the value after every component unmounts', () => {
    const first = renderHook(() => useGlobalState('kept', 0));
    act(() => first.result.current[1](5));
    first.unmount();

    expect(renderHook(() => useGlobalState('kept', 0)).result.current[0]).toBe(5);
  });
});
