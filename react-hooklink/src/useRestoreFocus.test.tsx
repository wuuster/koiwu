import { act, fireEvent, render, screen } from '@testing-library/react';
import { Suspense, startTransition, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useRestoreFocus, type RestoreFocusOptions } from './useRestoreFocus';

// The restore waits a microtask, so that anything made inert can take focus first.
const settle = () => act(async () => {});

function Harness({
  open,
  options,
  showTrigger = true,
}: {
  open: boolean;
  options?: RestoreFocusOptions;
  showTrigger?: boolean;
}) {
  useRestoreFocus(open, options);

  return (
    <>
      {showTrigger && <button>trigger</button>}
      {open && <input aria-label="inside" autoFocus />}
      <button>other</button>
    </>
  );
}

const trigger = () => screen.getByText('trigger');
const other = () => screen.getByText('other');

describe('useRestoreFocus', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns focus to the element that had it, even when something takes focus on opening', async () => {
    const { rerender } = render(<Harness open={false} />);
    trigger().focus();

    rerender(<Harness open />);
    // An autoFocus element took focus while opening.
    expect(document.activeElement).toBe(screen.getByLabelText('inside'));

    rerender(<Harness open={false} />);
    await settle();

    expect(document.activeElement).toBe(trigger());
  });

  it('restores when the component unmounts', async () => {
    const { rerender, unmount } = render(<Harness open={false} />);
    trigger().focus();
    rerender(<Harness open />);

    unmount();
    await settle();

    expect(document.activeElement).toBe(document.body);
    // The trigger is gone with the rest of the page, so there was nothing to focus.
  });

  it('does nothing when nothing had focus', async () => {
    const { rerender } = render(<Harness open={false} />);

    rerender(<Harness open />);
    rerender(<Harness open={false} />);
    await settle();

    expect(document.activeElement).toBe(document.body);
  });

  it('skips an element that has left the page', async () => {
    const { rerender } = render(<Harness open={false} />);
    trigger().focus();
    rerender(<Harness open />);

    rerender(<Harness open={false} showTrigger={false} />);
    await settle();

    expect(document.activeElement).toBe(document.body);
  });

  it('returns to `returnTo` when given one', async () => {
    const { rerender } = render(<Harness open={false} />);
    trigger().focus();
    const options = { returnTo: other() };
    rerender(<Harness open options={options} />);

    rerender(<Harness open={false} options={options} />);
    await settle();

    expect(document.activeElement).toBe(other());
  });

  it('is not undone by a restore that was still waiting when it opened again', async () => {
    const { rerender } = render(<Harness open={false} />);
    trigger().focus();
    rerender(<Harness open />);

    // Closed and opened again before the first restore could run.
    act(() => {
      rerender(<Harness open={false} />);
      rerender(<Harness open />);
    });
    await settle();
    expect(document.activeElement).toBe(screen.getByLabelText('inside'));

    // And it still knows where to go back to.
    rerender(<Harness open={false} />);
    await settle();
    expect(document.activeElement).toBe(trigger());
  });

  // HL-32: each opening takes its own origin, however soon it follows the last close.
  it('takes a fresh origin when it opens again before the last restore ran', async () => {
    const { rerender } = render(<Harness open={false} />);
    trigger().focus();
    rerender(<Harness open />);

    // Two separate commits, with the first restore still waiting to run.
    rerender(<Harness open={false} />);
    // The user is somewhere else when it opens again.
    other().focus();
    rerender(<Harness open />);
    await settle();
    rerender(<Harness open={false} />);
    await settle();

    expect(document.activeElement).toBe(other());
  });

  it('puts the focus back where the user pressed, in a browser that does not focus buttons', async () => {
    function Menu() {
      const [open, setOpen] = useState(false);
      useRestoreFocus(open);

      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          {open && (
            <>
              <input aria-label="inside" autoFocus />
              <button onClick={() => setOpen(false)}>close</button>
            </>
          )}
        </>
      );
    }
    render(<Menu />);
    // Pressed, never focused, as Safari behaves.
    fireEvent.click(screen.getByText('open'));
    expect(document.activeElement).toBe(screen.getByLabelText('inside'));

    fireEvent.click(screen.getByText('close'));
    await settle();

    expect(document.activeElement).toBe(screen.getByText('open'));
  });

  it('forgets a press once the task is over, and goes by what has focus', async () => {
    const { rerender } = render(<Harness open={false} />);
    fireEvent.click(trigger());
    await new Promise((resolve) => setTimeout(resolve, 5));

    other().focus();
    rerender(<Harness open />);
    rerender(<Harness open={false} />);
    await settle();

    expect(document.activeElement).toBe(other());
  });

  it('stops watching presses once no component is using it', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const first = render(<Harness open={false} />);
    const second = render(<Harness open={false} />);
    const listening = () => add.mock.calls.filter(([type]) => type === 'click').length;
    const stopped = () => remove.mock.calls.filter(([type]) => type === 'click').length;
    expect(listening()).toBeGreaterThan(0);

    first.unmount();
    expect(stopped()).toBeLessThan(listening());
    second.unmount();
    expect(stopped()).toBe(listening());
  });

  describe('keepMovedFocus', () => {
    // jsdom has no layout, so say that every element is on the page.
    const rendered = () =>
      vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);

    it('leaves focus where the user moved it', async () => {
      rendered();
      const options = { keepMovedFocus: true };
      const { rerender } = render(<Harness open={false} options={options} />);
      trigger().focus();
      rerender(<Harness open options={options} />);

      other().focus();
      rerender(<Harness open={false} options={options} />);
      await settle();

      expect(document.activeElement).toBe(other());
    });

    it('still restores when focus has nowhere to be', async () => {
      rendered();
      const options = { keepMovedFocus: true };
      const { rerender } = render(<Harness open={false} options={options} />);
      trigger().focus();
      rerender(<Harness open options={options} />);

      rerender(<Harness open={false} options={options} />);
      await settle();

      expect(document.activeElement).toBe(trigger());
    });

    it('restores by default, whatever has focus', async () => {
      rendered();
      const { rerender } = render(<Harness open={false} />);
      trigger().focus();
      rerender(<Harness open />);

      other().focus();
      rerender(<Harness open={false} />);
      await settle();

      expect(document.activeElement).toBe(trigger());
    });
  });

  it('takes what had focus when the change reaches the page, not when React first tried to render it', async () => {
    const gate = { ready: false, release: () => {} };
    const waiting = new Promise<void>((resolve) => {
      gate.release = () => {
        gate.ready = true;
        resolve();
      };
    });

    function Slow({ open }: { open: boolean }) {
      useRestoreFocus(open);
      if (open && !gate.ready) throw waiting;
      return open ? <input aria-label="inside" autoFocus /> : null;
    }

    function Page() {
      const [open, setOpen] = useState(false);

      return (
        <>
          <button onClick={() => startTransition(() => setOpen((value) => !value))}>toggle</button>
          <button>other</button>
          <Suspense fallback={null}>
            <Slow open={open} />
          </Suspense>
        </>
      );
    }

    render(<Page />);
    screen.getByText('toggle').focus();
    // The transition starts, and its render is thrown away while it waits.
    fireEvent.click(screen.getByText('toggle'));
    // While it waits, the user moves on, and the press is long forgotten.
    other().focus();
    await new Promise((resolve) => setTimeout(resolve, 5));

    await act(async () => gate.release());
    expect(document.activeElement).toBe(screen.getByLabelText('inside'));

    fireEvent.click(screen.getByText('toggle'));
    await settle();

    // Taken at the commit, so it is the element focused then, not the first one.
    expect(document.activeElement).toBe(other());
  });
});
