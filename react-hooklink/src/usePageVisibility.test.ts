import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePageVisibility } from './usePageVisibility';

describe('usePageVisibility', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is false while the tab is hidden', () => {
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const { result } = renderHook(() => usePageVisibility());
    expect(result.current).toBe(true);

    state.mockReturnValue('hidden');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(result.current).toBe(false);
  });
});
