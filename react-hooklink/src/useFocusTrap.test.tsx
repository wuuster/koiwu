import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFocusTrap, type FocusTrapOptions } from './useFocusTrap';

const settle = () => act(async () => {});

function Trap({
  active = true,
  options,
  label = 'trap',
  tabIndex,
  children,
}: {
  active?: boolean;
  options?: FocusTrapOptions;
  label?: string;
  tabIndex?: number;
  children?: ReactNode;
}) {
  const ref = useFocusTrap<HTMLDivElement>(active, options);

  return (
    <div ref={ref} data-testid={label} tabIndex={tabIndex}>
      {children}
    </div>
  );
}

// Returns whether the browser's own Tab was stopped.
const tab = (shiftKey = false) =>
  !fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab', shiftKey });

const button = (name: string) => screen.getByText(name);

describe('useFocusTrap', () => {
  afterEach(() => vi.restoreAllMocks());

  it('moves focus to the first element Tab stops on', () => {
    render(
      <>
        <button>outside</button>
        <Trap>
          <span>text</span>
          <button>one</button>
          <button>two</button>
        </Trap>
      </>,
    );

    expect(document.activeElement).toBe(button('one'));
  });

  it('can start on the container, or nowhere', () => {
    const { unmount } = render(
      <Trap options={{ initialFocus: 'container' }}>
        <button>one</button>
      </Trap>,
    );
    expect(document.activeElement).toBe(screen.getByTestId('trap'));
    unmount();

    render(
      <>
        <button>outside</button>
        <Trap options={{ initialFocus: false }}>
          <button>one</button>
        </Trap>
      </>,
    );
    expect(document.activeElement).toBe(document.body);
  });

  it('leaves alone focus that is already inside, such as an autoFocus element', () => {
    render(
      <Trap>
        <button>one</button>
        <input aria-label="chosen" autoFocus />
        <button>three</button>
      </Trap>,
    );

    expect(document.activeElement).toBe(screen.getByLabelText('chosen'));
  });

  it('wraps Tab from the last element to the first, and Shift+Tab the other way', () => {
    render(
      <Trap>
        <button>one</button>
        <button>two</button>
        <button>three</button>
      </Trap>,
    );

    button('three').focus();
    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(button('one'));

    expect(tab(true)).toBe(true);
    expect(document.activeElement).toBe(button('three'));
  });

  it('leaves Tab to the browser everywhere between the ends', () => {
    render(
      <Trap>
        <button>one</button>
        <button>two</button>
        <button>three</button>
      </Trap>,
    );

    button('two').focus();
    expect(tab()).toBe(false);
    expect(tab(true)).toBe(false);
  });

  it('holds focus on the container when there is nothing to tab to', () => {
    render(<Trap>just text</Trap>);
    const container = screen.getByTestId('trap');
    expect(document.activeElement).toBe(container);

    expect(tab()).toBe(true);
    expect(tab(true)).toBe(true);
    expect(document.activeElement).toBe(container);
  });

  it('brings Tab back inside from the page behind it', () => {
    render(
      <>
        <button>outside</button>
        <Trap>
          <button>one</button>
          <button>two</button>
        </Trap>
      </>,
    );
    // Focus lost to the page, as when its background is clicked.
    (document.activeElement as HTMLElement).blur();

    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(button('one'));

    (document.activeElement as HTMLElement).blur();
    expect(tab(true)).toBe(true);
    expect(document.activeElement).toBe(button('two'));
  });

  it('pulls focus back when something outside takes it', () => {
    render(
      <>
        <button>outside</button>
        <Trap>
          <button>one</button>
          <button>two</button>
        </Trap>
      </>,
    );
    button('two').focus();

    button('outside').focus();

    expect(document.activeElement).toBe(button('two'));
  });

  it('counts elements that are kept outside as inside', () => {
    render(
      <>
        <div data-hooklink-keep>
          <button>popup</button>
        </div>
        <div className="menu">
          <button>menu</button>
        </div>
        <Trap options={{ keep: '.menu' }}>
          <button>one</button>
          <button>two</button>
        </Trap>
      </>,
    );

    button('popup').focus();
    expect(document.activeElement).toBe(button('popup'));
    // Tab inside a kept element is the browser's.
    expect(tab()).toBe(false);

    button('menu').focus();
    expect(document.activeElement).toBe(button('menu'));
  });

  it('follows `active`: nothing is trapped, and no tabindex is left behind, once it is off', async () => {
    const { rerender } = render(
      <>
        <button>trigger</button>
        <button>outside</button>
        <Trap active={false}>
          <button>one</button>
        </Trap>
      </>,
    );
    button('trigger').focus();
    const container = screen.getByTestId('trap');
    expect(container.hasAttribute('tabindex')).toBe(false);

    rerender(
      <>
        <button>trigger</button>
        <button>outside</button>
        <Trap>
          <button>one</button>
        </Trap>
      </>,
    );
    expect(document.activeElement).toBe(button('one'));
    expect(container.getAttribute('tabindex')).toBe('-1');

    rerender(
      <>
        <button>trigger</button>
        <button>outside</button>
        <Trap active={false}>
          <button>one</button>
        </Trap>
      </>,
    );
    await settle();
    expect(container.hasAttribute('tabindex')).toBe(false);
    expect(document.activeElement).toBe(button('trigger'));

    button('outside').focus();
    expect(document.activeElement).toBe(button('outside'));
    expect(tab()).toBe(false);
  });

  it('keeps a tabindex the container already had', () => {
    const { rerender } = render(
      <Trap tabIndex={0}>
        <button>one</button>
      </Trap>,
    );
    expect(screen.getByTestId('trap').getAttribute('tabindex')).toBe('0');

    rerender(
      <Trap active={false} tabIndex={0}>
        <button>one</button>
      </Trap>,
    );
    expect(screen.getByTestId('trap').getAttribute('tabindex')).toBe('0');
  });

  it('returns focus to the trigger, even though an autoFocus element took it on opening', async () => {
    function Dialog() {
      const [open, setOpen] = useState(false);

      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          {open && (
            <Trap>
              <input aria-label="name" autoFocus />
              <button onClick={() => setOpen(false)}>close</button>
            </Trap>
          )}
        </>
      );
    }
    render(<Dialog />);
    button('open').focus();
    fireEvent.click(button('open'));
    expect(document.activeElement).toBe(screen.getByLabelText('name'));

    fireEvent.click(button('close'));
    await settle();

    expect(document.activeElement).toBe(button('open'));
  });

  it('does not return focus when told not to', async () => {
    const { rerender } = render(
      <>
        <button>trigger</button>
        <Trap active={false} options={{ restoreFocus: false }}>
          <button>one</button>
        </Trap>
      </>,
    );
    button('trigger').focus();

    rerender(
      <>
        <button>trigger</button>
        <Trap options={{ restoreFocus: false }}>
          <button>one</button>
        </Trap>
      </>,
    );
    rerender(
      <>
        <button>trigger</button>
        <Trap active={false} options={{ restoreFocus: false }}>
          <button>one</button>
        </Trap>
      </>,
    );
    await settle();

    expect(document.activeElement).toBe(button('one'));
  });

  describe('while the trap is on', () => {
    function List({ items, disabled = '' }: { items: string[]; disabled?: string }) {
      return (
        <Trap>
          {items.map((item) => (
            <button key={item} disabled={item === disabled}>
              {item}
            </button>
          ))}
        </Trap>
      );
    }

    it('moves focus to the neighbour of an element that is removed', async () => {
      const { rerender } = render(<List items={['a', 'b', 'c', 'd']} />);
      button('c').focus();

      rerender(<List items={['a', 'b', 'd']} />);
      await settle();

      // `d` now sits where `c` was.
      expect(document.activeElement).toBe(button('d'));
    });

    it('falls back to the last element when the last one is removed', async () => {
      const { rerender } = render(<List items={['a', 'b', 'c']} />);
      button('c').focus();

      rerender(<List items={['a', 'b']} />);
      await settle();

      expect(document.activeElement).toBe(button('b'));
    });

    it('moves focus on from an element that is disabled', async () => {
      const { rerender } = render(<List items={['a', 'b', 'c']} />);
      button('b').focus();

      rerender(<List items={['a', 'b', 'c']} disabled="b" />);
      await settle();

      expect(document.activeElement).toBe(button('c'));
    });

    it('leaves focus alone when a change does not touch it', async () => {
      const { rerender } = render(<List items={['a', 'b']} />);
      button('a').focus();

      rerender(<List items={['a', 'b', 'c']} />);
      await settle();

      expect(document.activeElement).toBe(button('a'));
    });
  });

  describe('when traps are nested', () => {
    function Nested({ inner }: { inner: boolean }) {
      return (
        <>
          <button>trigger</button>
          <Trap label="outer">
            <button>outer one</button>
            <button>outer two</button>
          </Trap>
          {inner && (
            <Trap label="inner">
              <button>inner one</button>
              <button>inner two</button>
            </Trap>
          )}
        </>
      );
    }

    it('lets only the newest act, and hands back control when it closes', async () => {
      const { rerender } = render(<Nested inner={false} />);
      button('outer two').focus();

      rerender(<Nested inner />);
      expect(document.activeElement).toBe(button('inner one'));

      // The outer trap does not pull focus back out of the inner one.
      button('inner two').focus();
      expect(document.activeElement).toBe(button('inner two'));
      expect(tab()).toBe(true);
      expect(document.activeElement).toBe(button('inner one'));

      rerender(<Nested inner={false} />);
      await settle();
      // Back where it was in the outer trap, which is in charge again.
      expect(document.activeElement).toBe(button('outer two'));
      expect(tab()).toBe(true);
      expect(document.activeElement).toBe(button('outer one'));
    });
  });

  describe('when the options of a trap change', () => {
    function Nested({ inner, keep }: { inner: boolean; keep?: string }) {
      return (
        <>
          <Trap label="outer" options={{ keep }}>
            <button>outer one</button>
            <button>outer two</button>
          </Trap>
          {inner && (
            <Trap label="inner">
              <button>inner one</button>
              <button>inner two</button>
            </Trap>
          )}
          <div className="menu">
            <button>menu</button>
          </div>
        </>
      );
    }

    // HL-31: changing an older trap's options must not make it the newest again.
    it('leaves the newest trap in charge, and focus where it is', async () => {
      const { rerender } = render(<Nested inner={false} />);
      rerender(<Nested inner />);
      expect(document.activeElement).toBe(button('inner one'));

      rerender(<Nested inner keep=".menu" />);
      await settle();

      expect(document.activeElement).toBe(button('inner one'));
      button('inner two').focus();
      expect(tab()).toBe(true);
      expect(document.activeElement).toBe(button('inner one'));
      // The outer trap does not pull focus out of the inner one.
      button('outer one').focus();
      expect(document.activeElement).toBe(button('inner one'));
    });

    it('uses the new options straight away', async () => {
      const { rerender } = render(<Nested inner={false} />);
      button('menu').focus();
      expect(document.activeElement).toBe(button('outer one'));

      rerender(<Nested inner={false} keep=".menu" />);
      await settle();
      button('menu').focus();

      expect(document.activeElement).toBe(button('menu'));
    });
  });

  it('does not take unnamed radio buttons for one group', () => {
    render(
      <Trap>
        <input type="radio" aria-label="one" />
        <input type="radio" aria-label="two" />
        <input type="radio" aria-label="three" />
      </Trap>,
    );
    const radio = (name: string) => screen.getByLabelText(name);
    radio('one').focus();

    // Each is a Tab stop of its own. Safari does not step from one to the next, so the trap does.
    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(radio('two'));
    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(radio('three'));
    // And it still wraps after the last, and back from the first.
    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(radio('one'));
    expect(tab(true)).toBe(true);
    expect(document.activeElement).toBe(radio('three'));
    expect(tab(true)).toBe(true);
    expect(document.activeElement).toBe(radio('two'));
  });

  // HL-39: the trap steps only from radio buttons that are Tab stops.
  it('leaves Tab alone on a radio button without a name that Tab does not stop on', () => {
    render(
      <Trap>
        <button>start</button>
        <input type="radio" tabIndex={-1} aria-label="by script" />
        <button>end</button>
      </Trap>,
    );
    screen.getByLabelText('by script').focus();

    expect(tab()).toBe(false);
    expect(tab(true)).toBe(false);
    expect(document.activeElement).toBe(screen.getByLabelText('by script'));
  });

  it('leaves Tab to the browser on radio buttons that have a name', () => {
    render(
      <Trap>
        <button>start</button>
        <input type="radio" name="size" aria-label="small" />
        <input type="radio" name="size" aria-label="large" defaultChecked />
        <button>end</button>
      </Trap>,
    );
    screen.getByLabelText('large').focus();

    expect(tab()).toBe(false);
    expect(tab(true)).toBe(false);
  });

  it('stops everything when it unmounts', () => {
    const { unmount } = render(
      <>
        <button>outside</button>
        <Trap>
          <button>one</button>
        </Trap>
      </>,
    );
    unmount();

    render(<button>after</button>);
    button('after').focus();

    expect(document.activeElement).toBe(button('after'));
    expect(tab()).toBe(false);
  });
});
