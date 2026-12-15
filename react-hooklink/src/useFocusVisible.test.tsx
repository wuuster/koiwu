import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFocusVisible } from './useFocusVisible';

function Probe({ autoFocus, show = true }: { autoFocus?: boolean; show?: boolean }) {
  const { ref, focusVisible } = useFocusVisible<HTMLButtonElement>();

  return (
    <>
      {show && (
        <button ref={ref} autoFocus={autoFocus}>
          target
        </button>
      )}
      <output data-testid="visible">{String(focusVisible)}</output>
      <button>other</button>
    </>
  );
}

const visible = () => screen.getByTestId('visible').textContent;
const target = () => screen.getByText('target');

// jsdom treats `:focus-visible` like `:focus`. Say what a browser would, to test
// that the hook asks the browser and does not decide for itself.
function browserSays(answers: () => boolean) {
  const matches = HTMLElement.prototype.matches;
  return vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation(function (
    this: HTMLElement,
    selector: string,
  ) {
    return selector === ':focus-visible' ? answers() : matches.call(this, selector);
  });
}

describe('useFocusVisible', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is false until something has focus', () => {
    render(<Probe />);

    expect(visible()).toBe('false');
  });

  it('follows what the browser says when the element gains focus', () => {
    let answer = false;
    browserSays(() => answer);
    render(<Probe />);

    // Focused by a click: the browser says no.
    act(() => target().focus());
    expect(visible()).toBe('false');

    act(() => target().blur());
    answer = true;
    // Focused with the keyboard: the browser says yes.
    act(() => target().focus());
    expect(visible()).toBe('true');
  });

  it('asks again on a key press, since a key after a click turns the ring on', () => {
    let answer = false;
    browserSays(() => answer);
    render(<Probe />);
    act(() => target().focus());
    expect(visible()).toBe('false');

    answer = true;
    fireEvent.keyDown(target(), { key: 'ArrowDown' });

    expect(visible()).toBe('true');
  });

  it('is false again on blur', () => {
    browserSays(() => true);
    render(<Probe />);
    act(() => target().focus());
    expect(visible()).toBe('true');

    act(() => target().blur());

    expect(visible()).toBe('false');
  });

  it('agrees with the selector at every step', () => {
    render(<Probe />);
    const check = () => expect(visible()).toBe(String(target().matches(':focus-visible')));

    check();
    act(() => target().focus());
    check();
    fireEvent.keyDown(target(), { key: 'Tab' });
    check();
    act(() => target().blur());
    check();
  });

  it('says true when the browser cannot evaluate the selector', () => {
    const matches = HTMLElement.prototype.matches;
    vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation(function (
      this: HTMLElement,
      selector: string,
    ) {
      if (selector === ':focus-visible') throw new SyntaxError('not a valid selector');
      return matches.call(this, selector);
    });
    render(<Probe />);

    act(() => target().focus());

    expect(visible()).toBe('true');
  });

  it('picks up an element that was focused before it was listened to', () => {
    browserSays(() => true);

    render(<Probe autoFocus />);

    expect(document.activeElement).toBe(target());
    expect(visible()).toBe('true');
  });

  it('is false again when the focused element leaves the page, which sends no blur', () => {
    browserSays(() => true);
    const { rerender } = render(<Probe />);
    act(() => target().focus());
    expect(visible()).toBe('true');

    rerender(<Probe show={false} />);

    expect(visible()).toBe('false');
  });

  it('only counts the element itself, not what is inside it', () => {
    function Group() {
      const { ref, focusVisible } = useFocusVisible<HTMLDivElement>();
      const [, rerender] = useState(0);

      return (
        <div ref={ref} onClick={() => rerender((n) => n + 1)}>
          <button>inside</button>
          <output data-testid="group">{String(focusVisible)}</output>
        </div>
      );
    }
    browserSays(() => true);
    render(<Group />);

    act(() => screen.getByText('inside').focus());

    // A focus event does not bubble, so the group is not told.
    expect(screen.getByTestId('group').textContent).toBe('false');
  });

  it('stops listening when it unmounts', () => {
    const { unmount } = render(<Probe />);
    const element = target();
    const remove = vi.spyOn(element, 'removeEventListener');

    unmount();

    const types = remove.mock.calls.map(([type]) => type);
    expect(types).toEqual(expect.arrayContaining(['focus', 'keydown', 'blur']));
  });
});
