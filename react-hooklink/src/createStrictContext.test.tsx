import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createStrictContext } from './createStrictContext';

const [ThemeProvider, useTheme] = createStrictContext<string | null>('Theme');

describe('createStrictContext', () => {
  it('gives the provided value, including null', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ThemeProvider value={null}>{children}</ThemeProvider>
    );

    const { result } = renderHook(() => useTheme(), { wrapper });

    expect(result.current).toBeNull();
  });

  it('throws a clear error without a provider', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(() => useTheme())).toThrow('No provider found for the "Theme" context');

    log.mockRestore();
  });
});
