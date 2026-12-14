import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useBoolean } from './useBoolean';

describe('useBoolean', () => {
  it('starts false unless told otherwise', () => {
    expect(renderHook(() => useBoolean()).result.current.value).toBe(false);
    expect(renderHook(() => useBoolean(true)).result.current.value).toBe(true);
  });

  it('sets and toggles the value', () => {
    const { result } = renderHook(() => useBoolean());

    act(() => result.current.setTrue());
    expect(result.current.value).toBe(true);

    act(() => result.current.setFalse());
    expect(result.current.value).toBe(false);

    act(() => result.current.toggle());
    expect(result.current.value).toBe(true);

    act(() => result.current.setValue(false));
    expect(result.current.value).toBe(false);
  });

  it('keeps the same helper functions between renders', () => {
    const { result } = renderHook(() => useBoolean());
    const { setTrue, setFalse, toggle } = result.current;

    act(() => toggle());

    expect(result.current.setTrue).toBe(setTrue);
    expect(result.current.setFalse).toBe(setFalse);
    expect(result.current.toggle).toBe(toggle);
  });
});
