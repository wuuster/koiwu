import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inspector } from './inspect';
import { useBoolean } from './useBoolean';

afterEach(() => {
  vi.unstubAllEnvs();
  inspector.disable();
});

describe('the inspector in a production build', () => {
  it('cannot be turned on, so no value is copied', () => {
    vi.stubEnv('NODE_ENV', 'production');
    inspector.enable();
    renderHook(() => useBoolean(true));
    expect(inspector.entries()).toEqual([]);
  });

  it('can be in development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    inspector.enable();
    renderHook(() => useBoolean(true));
    expect(inspector.entries()).toHaveLength(1);
  });
});
