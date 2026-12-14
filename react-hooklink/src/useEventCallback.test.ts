import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useEventCallback } from './useEventCallback';

describe('useEventCallback', () => {
  it('keeps one identity but runs the latest callback', () => {
    const { result, rerender } = renderHook(
      ({ greeting }) => useEventCallback((name: string) => `${greeting} ${name}`),
      { initialProps: { greeting: 'Hi' } },
    );
    const first = result.current;

    expect(first('Koi')).toBe('Hi Koi');

    rerender({ greeting: 'Bye' });

    expect(result.current).toBe(first);
    expect(first('Koi')).toBe('Bye Koi');
  });
});
