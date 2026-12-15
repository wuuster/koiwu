import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStateMachine } from './useStateMachine';

const door = {
  initial: 'closed',
  states: {
    closed: { open: 'opened', lock: 'locked' },
    opened: { close: 'closed' },
    locked: { unlock: 'closed' },
  },
} as const;

describe('useStateMachine', () => {
  it('follows only the listed transitions', () => {
    const { result } = renderHook(() => useStateMachine(door));
    const { send } = result.current;
    expect(result.current.state).toBe('closed');

    act(() => send('open'));
    expect(result.current.state).toBe('opened');

    act(() => send('lock'));
    expect(result.current.state).toBe('opened');
    expect(result.current.can('lock')).toBe(false);
    expect(result.current.can('close')).toBe(true);
    expect(result.current.send).toBe(send);

    act(() => result.current.reset());
    expect(result.current.state).toBe('closed');
  });
});
