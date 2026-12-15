import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useRovingTabIndex, type RovingTabIndexOptions } from './useRovingTabIndex';

interface Item {
  name: string;
  disabled?: boolean;
  ariaDisabled?: boolean;
  hidden?: boolean;
  display?: 'none';
}

const settle = () => act(async () => {});

function Group({
  items,
  options,
  direction,
  offset = 0,
  children,
}: {
  items: (string | Item)[];
  options?: RovingTabIndexOptions;
  direction?: 'rtl';
  offset?: number;
  children?: ReactNode;
}) {
  const { activeIndex, setActiveIndex, getContainerProps, getItemProps } =
    useRovingTabIndex<HTMLDivElement>(options);

  return (
    <div role="toolbar" aria-label="tools" style={{ direction }} {...getContainerProps()}>
      {items.map((entry, index) => {
        const item = typeof entry === 'string' ? { name: entry } : entry;
        return (
          <button
            key={item.name}
            disabled={item.disabled}
            aria-disabled={item.ariaDisabled || undefined}
            hidden={item.hidden}
            style={{ display: item.display }}
            {...getItemProps(index + offset)}
          >
            {item.name}
          </button>
        );
      })}
      {children}
      <output data-testid="active">{activeIndex}</output>
      <button onClick={() => setActiveIndex(2)}>jump</button>
    </div>
  );
}

const button = (name: string) => screen.getByRole('button', { name, hidden: true });
// Focus from a script, which React only sees (and updates for) inside `act`.
const focus = (name: string) => act(() => button(name).focus());
const active = () => screen.getByTestId('active').textContent;
const focused = () => document.activeElement?.textContent;
// The names of the items Tab can land on.
const tabStops = () =>
  screen
    .getAllByRole('button', { hidden: true })
    .filter((element) => element.getAttribute('tabindex') === '0')
    .map((element) => element.textContent);
// Returns whether the page kept the key, as `false` means it was handled.
const press = (key: string, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, ...init });

describe('useRovingTabIndex', () => {
  it('makes one item the only Tab stop', () => {
    render(<Group items={['a', 'b', 'c']} />);

    expect(tabStops()).toEqual(['a']);
    expect(active()).toBe('0');
  });

  it('starts on `initialIndex`', () => {
    render(<Group items={['a', 'b', 'c']} options={{ initialIndex: 2 }} />);

    expect(tabStops()).toEqual(['c']);
  });

  it('moves with the arrow keys, taking the Tab stop along', () => {
    render(<Group items={['a', 'b', 'c']} />);
    button('a').focus();

    expect(press('ArrowRight')).toBe(false);
    expect(focused()).toBe('b');
    expect(tabStops()).toEqual(['b']);

    press('ArrowRight');
    expect(focused()).toBe('c');

    press('ArrowLeft');
    expect(focused()).toBe('b');
  });

  it('goes round at the ends, or stops there', () => {
    const { rerender } = render(<Group items={['a', 'b', 'c']} />);
    button('c').focus();
    press('ArrowRight');
    expect(focused()).toBe('a');
    press('ArrowLeft');
    expect(focused()).toBe('c');

    rerender(<Group items={['a', 'b', 'c']} options={{ loop: false }} />);
    press('ArrowRight');
    expect(focused()).toBe('c');
    button('a').focus();
    press('ArrowLeft');
    expect(focused()).toBe('a');
  });

  it('jumps to the ends with Home and End', () => {
    render(<Group items={['a', 'b', 'c', 'd']} />);
    button('b').focus();

    expect(press('End')).toBe(false);
    expect(focused()).toBe('d');
    expect(press('Home')).toBe(false);
    expect(focused()).toBe('a');
  });

  describe('orientation', () => {
    it('is horizontal by default: the up and down keys are left alone', () => {
      render(<Group items={['a', 'b']} />);
      button('a').focus();

      expect(press('ArrowDown')).toBe(true);
      expect(press('ArrowUp')).toBe(true);
      expect(focused()).toBe('a');
    });

    it('can be vertical: the left and right keys are left alone', () => {
      render(<Group items={['a', 'b']} options={{ orientation: 'vertical' }} />);
      button('a').focus();

      expect(press('ArrowRight')).toBe(true);
      expect(focused()).toBe('a');
      expect(press('ArrowDown')).toBe(false);
      expect(focused()).toBe('b');
      press('ArrowUp');
      expect(focused()).toBe('a');
    });

    it('can be both', () => {
      render(<Group items={['a', 'b', 'c']} options={{ orientation: 'both' }} />);
      button('a').focus();

      press('ArrowDown');
      expect(focused()).toBe('b');
      press('ArrowRight');
      expect(focused()).toBe('c');
      press('ArrowUp');
      expect(focused()).toBe('b');
      press('ArrowLeft');
      expect(focused()).toBe('a');
    });

    it('swaps the horizontal arrows in a right-to-left page, and only those', () => {
      const { rerender } = render(<Group items={['a', 'b', 'c']} direction="rtl" />);
      button('b').focus();

      press('ArrowLeft');
      expect(focused()).toBe('c');
      press('ArrowRight');
      expect(focused()).toBe('b');

      rerender(
        <Group items={['a', 'b', 'c']} direction="rtl" options={{ orientation: 'vertical' }} />,
      );
      press('ArrowDown');
      expect(focused()).toBe('c');
    });
  });

  describe('disabled items', () => {
    it('are always skipped when natively disabled', () => {
      render(<Group items={['a', { name: 'b', disabled: true }, 'c']} />);
      button('a').focus();

      press('ArrowRight');
      expect(focused()).toBe('c');
      press('ArrowLeft');
      expect(focused()).toBe('a');
      press('End');
      expect(focused()).toBe('c');
    });

    it('make the first usable item the way in, when the first one is disabled', async () => {
      render(<Group items={[{ name: 'a', disabled: true }, 'b', 'c']} />);
      await settle();

      expect(tabStops()).toEqual(['b']);
    });

    it('stay in reach when only marked aria-disabled, by default', () => {
      render(<Group items={['a', { name: 'b', ariaDisabled: true }, 'c']} />);
      button('a').focus();

      press('ArrowRight');
      expect(focused()).toBe('b');
    });

    it('are skipped when marked aria-disabled and `skipDisabled` is on', async () => {
      render(
        <Group
          items={[{ name: 'a', ariaDisabled: true }, { name: 'b', ariaDisabled: true }, 'c', 'd']}
          options={{ skipDisabled: true }}
        />,
      );
      await settle();
      expect(tabStops()).toEqual(['c']);

      button('d').focus();
      press('ArrowRight');
      expect(focused()).toBe('c');
      press('Home');
      expect(focused()).toBe('c');
    });

    it('leave nothing to move to when everything is disabled', async () => {
      render(<Group items={[{ name: 'a', disabled: true }, { name: 'b', disabled: true }]} />);
      await settle();
      button('jump').focus();

      // The key is not on an item, so there is nothing for the group to do.
      expect(press('ArrowRight')).toBe(true);
      expect(active()).toBe('0');
    });

    it('leave a group of one where it is, going round', () => {
      render(<Group items={['a']} />);
      button('a').focus();

      press('ArrowRight');

      expect(focused()).toBe('a');
    });
  });

  describe('when the list changes', () => {
    it('moves the Tab stop to the last item when the active, last one is removed', async () => {
      const { rerender } = render(<Group items={['a', 'b', 'c']} />);
      focus('c');
      expect(tabStops()).toEqual(['c']);

      rerender(<Group items={['a', 'b']} />);
      await settle();

      expect(tabStops()).toEqual(['b']);
      expect(active()).toBe('1');
    });

    it('moves it when the active item becomes disabled', async () => {
      const { rerender } = render(<Group items={['a', 'b', 'c']} />);
      focus('b');

      rerender(<Group items={['a', { name: 'b', disabled: true }, 'c']} />);
      await settle();

      // The next usable one.
      expect(tabStops()).toEqual(['c']);
    });

    it('moves it when the active item becomes hidden', async () => {
      const { rerender } = render(<Group items={['a', 'b']} />);

      rerender(<Group items={[{ name: 'a', hidden: true }, 'b']} />);
      await settle();

      expect(tabStops()).toEqual(['b']);
    });

    it('moves it for a change the component did not render, such as a child that updates itself', async () => {
      render(<Group items={['a', 'b']} />);
      focus('b');

      act(() => button('b').setAttribute('disabled', ''));
      await settle();

      expect(tabStops()).toEqual(['a']);
    });

    // HL-33: the indices of the items can change, and CSS can hide an item.
    it('keeps a Tab stop when the indices of the items change', async () => {
      const { rerender } = render(<Group items={['a', 'b']} />);
      expect(tabStops()).toEqual(['a']);

      rerender(<Group items={['a', 'b']} offset={3} />);
      await settle();

      expect(tabStops()).toEqual(['a']);
      focus('a');
      press('ArrowRight');
      expect(focused()).toBe('b');
    });

    it('keeps a Tab stop when the indices change to ones before the active item', async () => {
      const { rerender } = render(<Group items={['a', 'b', 'c']} options={{ initialIndex: 2 }} offset={5} />);
      await settle();
      // Nothing is at index 2, so the Tab stop is the next item.
      expect(tabStops()).toEqual(['a']);

      rerender(<Group items={['a', 'b', 'c']} options={{ initialIndex: 2 }} offset={0} />);
      await settle();

      // Index 5 has gone, so it is the last one before it.
      expect(tabStops()).toEqual(['c']);
    });

    it('moves the Tab stop off an item that CSS hides', async () => {
      const { rerender } = render(<Group items={['a', 'b', 'c']} />);

      rerender(<Group items={[{ name: 'a', display: 'none' }, 'b', 'c']} />);
      await settle();

      expect(tabStops()).toEqual(['b']);
    });

    it('moves the Tab stop off an item that a script hides', async () => {
      render(<Group items={['a', 'b', 'c']} />);
      focus('b');

      act(() => void (button('b').style.display = 'none'));
      await settle();

      expect(tabStops()).toEqual(['c']);
    });

    it('moves the Tab stop off an item that a style rule hides as the window changes size', async () => {
      render(<Group items={['a', 'b', 'c']} />);
      const rule = document.createElement('style');
      rule.textContent = '[data-roving-item="0"] { display: none }';
      document.head.append(rule);

      try {
        // Nothing inside the group changed, so nothing is noticed yet.
        await settle();
        expect(tabStops()).toEqual(['a']);

        act(() => void window.dispatchEvent(new Event('resize')));
        await settle();

        expect(tabStops()).toEqual(['b']);
      } finally {
        rule.remove();
      }
    });

    // HL-37: nothing inside the group changes when something above it is shown.
    it('finds a usable item when the parent it was hidden in is shown', async () => {
      render(
        <div data-testid="parent" hidden>
          <Group items={[{ name: 'a', disabled: true }, 'b']} />
        </div>,
      );
      await settle();

      act(() => screen.getByTestId('parent').removeAttribute('hidden'));
      await settle();

      expect(tabStops()).toEqual(['b']);
    });

    // HL-40: a disabled fieldset disables everything inside it, and enabling it changes nothing inside.
    it('finds a usable item when a disabled fieldset around the group is enabled', async () => {
      render(
        <fieldset data-testid="fieldset" disabled>
          <Group items={[{ name: 'a', disabled: true }, 'b']} />
        </fieldset>,
      );
      await settle();
      expect(button('b').matches(':disabled')).toBe(true);

      act(() => screen.getByTestId('fieldset').removeAttribute('disabled'));
      await settle();

      expect(tabStops()).toEqual(['b']);
    });

    it('finds a usable item when something further up is shown, by a style or a class', async () => {
      render(
        <section data-testid="far" style={{ display: 'none' }}>
          <div>
            <Group items={[{ name: 'a', disabled: true }, 'b']} />
          </div>
        </section>,
      );
      await settle();

      act(() => void (screen.getByTestId('far').style.display = ''));
      await settle();

      expect(tabStops()).toEqual(['b']);
    });

    it('steps over items that CSS hides, and over those inside something hidden', () => {
      render(
        <Group items={['a', { name: 'b', display: 'none' }, 'c']}>
          <div style={{ display: 'none' }}>
            <button {...{ 'data-roving-item': 9 }}>d</button>
          </div>
        </Group>,
      );
      button('a').focus();

      press('ArrowRight');
      expect(focused()).toBe('c');
      press('ArrowRight');
      expect(focused()).toBe('a');
      press('End');
      expect(focused()).toBe('c');
    });

    it('keeps exactly one Tab stop when items are reordered, by position', async () => {
      const { rerender } = render(<Group items={['a', 'b', 'c']} />);
      focus('b');

      rerender(<Group items={['c', 'b', 'a']} />);
      await settle();
      expect(tabStops()).toEqual(['b']);

      rerender(<Group items={['b', 'a', 'c']} />);
      await settle();
      expect(tabStops()).toEqual(['a']);
    });

    it('starts again when items come back after the list was empty', async () => {
      const { rerender } = render(<Group items={[]} />);
      await settle();
      expect(tabStops()).toEqual([]);

      rerender(<Group items={['a', 'b']} />);
      await settle();

      expect(tabStops()).toEqual(['a']);
    });

    it('stops watching when the group goes away', () => {
      const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
      const { unmount } = render(<Group items={['a', 'b']} />);
      disconnect.mockClear();

      unmount();

      expect(disconnect).toHaveBeenCalled();
      disconnect.mockRestore();
    });

    it('moves the Tab stop on when the active item is set to one that cannot be used', async () => {
      render(<Group items={['a', 'b', { name: 'c', disabled: true }]} />);

      // "jump" makes item 2, which is disabled, the active one.
      fireEvent.click(button('jump'));
      await settle();

      expect(tabStops()).toEqual(['b']);
    });
  });

  it('takes focus as the active item, whether it came from a key, a click or a script', () => {
    render(<Group items={['a', 'b', 'c']} />);

    focus('c');
    expect(active()).toBe('2');
    expect(tabStops()).toEqual(['c']);

    fireEvent.focus(button('b'));
    expect(active()).toBe('1');
  });

  it('can be told which item is active, without moving focus', () => {
    render(<Group items={['a', 'b', 'c']} />);

    fireEvent.click(button('jump'));

    expect(active()).toBe('2');
    expect(tabStops()).toEqual(['c']);
  });

  it('leaves keys with a modifier to the browser, and keys it does not use', () => {
    render(<Group items={['a', 'b']} />);
    button('a').focus();

    expect(press('ArrowRight', { ctrlKey: true })).toBe(true);
    expect(press('ArrowRight', { altKey: true })).toBe(true);
    expect(press('ArrowRight', { metaKey: true })).toBe(true);
    expect(press('a')).toBe(true);
    expect(press('Enter')).toBe(true);
    expect(focused()).toBe('a');
  });

  it('does nothing for a key that comes from something that is not an item', () => {
    render(
      <Group items={['a', 'b']}>
        <button>not an item</button>
      </Group>,
    );
    button('not an item').focus();

    expect(press('ArrowRight')).toBe(true);
    expect(focused()).toBe('not an item');
  });

  describe('where the arrow keys are already in use', () => {
    function Wrapper({ field }: { field: (props: object) => ReactNode }) {
      const { getContainerProps, getItemProps } = useRovingTabIndex<HTMLDivElement>();

      return (
        <div role="toolbar" aria-label="tools" {...getContainerProps()}>
          <button {...getItemProps(0)}>first</button>
          {field(getItemProps(1))}
          <button {...getItemProps(2)}>last</button>
        </div>
      );
    }

    it.each([
      ['a text field', (props: object) => <input aria-label="field" {...props} />],
      ['a search field', (props: object) => <input type="search" aria-label="field" {...props} />],
      ['a text area', (props: object) => <textarea aria-label="field" {...props} />],
      [
        'a select',
        (props: object) => (
          <select aria-label="field" {...props}>
            <option>one</option>
          </select>
        ),
      ],
      [
        'an editable element',
        (props: object) => (
          <div role="textbox" contentEditable aria-label="field" suppressContentEditableWarning {...props}>
            text
          </div>
        ),
      ],
    ])('leaves them alone in %s, including Home and End', (_name, field) => {
      render(<Wrapper field={field} />);
      screen.getByLabelText('field').focus();

      for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) expect(press(key)).toBe(true);
      expect(document.activeElement).toBe(screen.getByLabelText('field'));
    });

    it.each([
      ['a button input', (props: object) => <input type="button" value="field" {...props} />],
      ['a checkbox', (props: object) => <input type="checkbox" aria-label="field" {...props} />],
    ])('still moves from %s', (_name, field) => {
      render(<Wrapper field={field} />);
      (document.querySelector('[data-roving-item="1"]') as HTMLElement).focus();

      press('ArrowRight');

      expect(focused()).toBe('last');
    });
  });

  describe('when groups are nested', () => {
    function Nested() {
      const outer = useRovingTabIndex<HTMLDivElement>();
      const inner = useRovingTabIndex<HTMLDivElement>();

      return (
        <div role="toolbar" aria-label="outer" {...outer.getContainerProps()}>
          <button {...outer.getItemProps(0)}>outer one</button>
          <div role="toolbar" aria-label="inner" {...inner.getContainerProps()}>
            <button {...inner.getItemProps(0)}>inner one</button>
            <button {...inner.getItemProps(1)}>inner two</button>
          </div>
          <button {...outer.getItemProps(1)}>outer two</button>
          <output data-testid="outer-active">{outer.activeIndex}</output>
          <output data-testid="inner-active">{inner.activeIndex}</output>
        </div>
      );
    }

    it('lets only the innermost group move focus', () => {
      render(<Nested />);
      button('inner one').focus();

      press('ArrowRight');

      expect(focused()).toBe('inner two');
      expect(screen.getByTestId('inner-active').textContent).toBe('1');
      expect(screen.getByTestId('outer-active').textContent).toBe('0');
    });

    it('does not let the outer group act on a key that the inner group leaves alone', () => {
      function Mixed() {
        const outer = useRovingTabIndex<HTMLDivElement>();
        const inner = useRovingTabIndex<HTMLDivElement>({ orientation: 'vertical' });

        return (
          <div role="toolbar" aria-label="outer" {...outer.getContainerProps()}>
            <button {...outer.getItemProps(0)}>outer one</button>
            <div role="menu" aria-label="inner" {...inner.getContainerProps()}>
              <button {...inner.getItemProps(0)}>inner one</button>
              <button {...inner.getItemProps(1)}>inner two</button>
            </div>
            <button {...outer.getItemProps(1)}>outer two</button>
          </div>
        );
      }
      render(<Mixed />);
      button('inner one').focus();

      // The inner group is vertical, so it ignores this, and the outer is not asked.
      expect(press('ArrowRight')).toBe(true);
      expect(focused()).toBe('inner one');
      press('ArrowDown');
      expect(focused()).toBe('inner two');
    });

    it('keeps the inner items out of the outer group', () => {
      render(<Nested />);
      button('outer one').focus();

      press('ArrowRight');
      expect(focused()).toBe('outer two');
      press('ArrowRight');
      expect(focused()).toBe('outer one');
      press('End');
      expect(focused()).toBe('outer two');
    });
  });
});
