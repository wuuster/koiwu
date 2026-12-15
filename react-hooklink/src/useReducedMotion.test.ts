import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useReducedMotion } from './useReducedMotion';

// jsdom does not implement matchMedia.
function fakeMatchMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  const asked: string[] = [];

  vi.stubGlobal('matchMedia', (media: string) => {
    asked.push(media);
    return {
      media,
      get matches() {
        return matches;
      },
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    };
  });

  return {
    asked,
    listeners,
    change(next: boolean) {
      matches = next;
      listeners.forEach((listener) => listener());
    },
  };
}

describe('useReducedMotion', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it('asks the browser about reduced motion, and follows the setting', () => {
    const media = fakeMatchMedia(false);
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
    expect(media.asked).toContain('(prefers-reduced-motion: reduce)');

    act(() => media.change(true));
    expect(result.current).toBe(true);
  });

  it('stops listening on unmount', () => {
    const media = fakeMatchMedia(true);
    const { unmount } = renderHook(() => useReducedMotion());
    expect(media.listeners.size).toBe(1);

    unmount();

    expect(media.listeners.size).toBe(0);
  });
});
