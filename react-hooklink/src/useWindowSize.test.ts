import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWindowSize } from './useWindowSize';

describe('useWindowSize', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('follows the window', () => {
    vi.stubGlobal('innerWidth', 800);
    vi.stubGlobal('innerHeight', 600);
    const { result } = renderHook(() => useWindowSize());
    expect(result.current).toEqual({ width: 800, height: 600 });

    vi.stubGlobal('innerWidth', 400);
    act(() => void window.dispatchEvent(new Event('resize')));
    expect(result.current).toEqual({ width: 400, height: 600 });
  });
});
