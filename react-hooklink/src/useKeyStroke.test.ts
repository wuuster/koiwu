import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useKeyStroke } from './useKeyStroke';

// Returns false when the event's default action was prevented.
const press = (key: string, init: KeyboardEventInit = {}, target: Element | Window = window) =>
  fireEvent.keyDown(target, { key, ...init });

const spy = () => vi.fn<(event: KeyboardEvent) => void>();

describe('useKeyStroke', () => {
  it('matches a single key, ignoring case', () => {
    const handler = spy();
    renderHook(() => useKeyStroke('escape', handler));

    press('Escape');
    press('Enter');

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('requires exactly the listed modifiers', () => {
    const handler = spy();
    renderHook(() => useKeyStroke('ctrl+k', handler));

    press('k');
    press('k', { ctrlKey: true, shiftKey: true });
    press('k', { ctrlKey: true, metaKey: true });
    expect(handler).not.toHaveBeenCalled();

    press('k', { ctrlKey: true });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('treats mod as Ctrl or Cmd', () => {
    const handler = spy();
    renderHook(() => useKeyStroke('mod+s', handler));

    press('s', { ctrlKey: true });
    press('s', { metaKey: true });
    press('s');

    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('accepts several combinations, aliases and symbols', () => {
    const handler = spy();
    renderHook(() => useKeyStroke(['esc', 'space', '?', 'ctrl++'], handler));

    press('Escape');
    press(' ');
    press('?', { shiftKey: true });
    press('+', { ctrlKey: true, shiftKey: true });

    expect(handler).toHaveBeenCalledTimes(4);
  });

  it('matches the physical key when Alt changes the character', () => {
    const handler = spy();
    renderHook(() => useKeyStroke('alt+k', handler));

    press('˚', { altKey: true, code: 'KeyK' });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('can prevent the browser default', () => {
    renderHook(() => useKeyStroke('mod+s', spy(), { preventDefault: true }));

    expect(press('s', { ctrlKey: true })).toBe(false);
    expect(press('a')).toBe(true);
  });

  it('can ignore typing in text fields', () => {
    const handler = spy();
    const input = document.body.appendChild(document.createElement('input'));
    renderHook(() => useKeyStroke('k', handler, { ignoreInputs: true }));

    press('k', {}, input);
    expect(handler).not.toHaveBeenCalled();

    press('k', {}, document.body);
    expect(handler).toHaveBeenCalledTimes(1);
    input.remove();
  });

  it('is off while the target is null', () => {
    const handler = spy();
    renderHook(() => useKeyStroke('k', handler, { target: null }));

    press('k');

    expect(handler).not.toHaveBeenCalled();
  });
});
