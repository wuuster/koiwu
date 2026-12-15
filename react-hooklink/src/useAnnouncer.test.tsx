import { act, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { useEffect, useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAnnouncer, type AnnouncerOptions } from './useAnnouncer';

// The function the hook returns, always read from the latest render.
function mount(options?: AnnouncerOptions) {
  const hook = renderHook((props: AnnouncerOptions | undefined) => useAnnouncer(props), {
    initialProps: options,
  });
  return {
    ...hook,
    announce: (...args: Parameters<typeof hook.result.current>) => hook.result.current(...args),
  };
}

// A child that speaks from its own effect, as a component below the one with the hook can.
function Child({ announce, text }: { announce: (message: string) => void; text: string }) {
  useEffect(() => announce(text), [announce, text]);
  return null;
}

function Parent({ container, text }: { container?: HTMLElement | null; text: string }) {
  const announce = useAnnouncer({ container });
  return <Child announce={announce} text={text} />;
}

// React 19.2 and later. Not in React 18, where the tests that use it are skipped.
const Activity = (React as unknown as { Activity?: React.ComponentType<{ mode: 'visible' | 'hidden'; children: ReactNode }> })
  .Activity;

const hosts = () => document.querySelectorAll('[data-hooklink-live]');
const status = () => screen.getByRole('status');
const alert = () => screen.getByRole('alert');
const messages = (region: HTMLElement) => [...region.children].map((node) => node.textContent);
const topLevel = () => document.body.querySelectorAll(':scope > [data-hooklink-live]');

describe('useAnnouncer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('puts two hidden live regions in the page before anything is said', () => {
    mount();

    expect(hosts()).toHaveLength(1);
    expect(status().children).toHaveLength(0);
    expect(alert().children).toHaveLength(0);
    // The role sets the urgency. Both imply "read it all again", which is turned off.
    for (const region of [status(), alert()]) {
      expect(region.getAttribute('aria-atomic')).toBe('false');
      expect(region.hasAttribute('aria-live')).toBe(false);
    }
    // Hidden by size and clipping, set through the style object and not an attribute.
    const host = hosts()[0] as HTMLElement;
    expect(host.style.position).toBe('absolute');
    expect(host.style.width).toBe('1px');
    expect(host.parentElement).toBe(document.body);
  });

  it('speaks politely unless it is told otherwise', () => {
    const { announce } = mount();

    announce('3 results');
    announce('Connection lost', 'assertive');

    expect(messages(status())).toEqual(['3 results']);
    expect(messages(alert())).toEqual(['Connection lost']);
  });

  it('keeps messages that come close together, in order, and says a repeat again', () => {
    const { announce } = mount();

    announce('Saving');
    announce('Saved');
    announce('Saved');

    expect(messages(status())).toEqual(['Saving', 'Saved', 'Saved']);
  });

  it('lets old messages go, after a while and when there are too many', () => {
    const { announce } = mount();

    announce('first');
    act(() => void vi.advanceTimersByTime(3000));
    announce('second');
    act(() => void vi.advanceTimersByTime(2500));
    expect(messages(status())).toEqual(['second']);

    for (let i = 0; i < 12; i++) announce(`message ${i}`);
    expect(status().children.length).toBeLessThanOrEqual(8);
    expect(messages(status()).at(-1)).toBe('message 11');
  });

  it('shares one pair of regions between components, and removes it after the last', () => {
    const first = mount();
    const second = mount();
    expect(hosts()).toHaveLength(1);

    first.unmount();
    expect(hosts()).toHaveLength(1);

    second.unmount();
    expect(hosts()).toHaveLength(0);
  });

  // HL-38: an effect below the hook runs before the hook's own, and during a replay or a change of container.
  describe.each([{ reactStrictMode: true }, { reactStrictMode: false }])('with %o', (config) => {
    it('keeps what a child says from its effect when everything mounts', () => {
      render(<Parent text="Hello" />, config);

      expect(messages(status())).toEqual(['Hello']);
      expect(hosts()).toHaveLength(1);
    });

    it('keeps what a child says in the same commit as a change of container', () => {
      const first = document.body.appendChild(document.createElement('div'));
      const second = document.body.appendChild(document.createElement('div'));
      const { rerender } = render(<Parent container={first} text="one" />, config);
      expect(messages(first.querySelector('[role=status]') as HTMLElement)).toEqual(['one']);

      rerender(<Parent container={second} text="two" />);

      expect(messages(second.querySelector('[role=status]') as HTMLElement)).toEqual(['two']);
      expect(first.querySelector('[data-hooklink-live]')).toBeNull();
    });
  });

  // HL-41: hidden content has its effects cleaned up, and run again when it is shown.
  describe.skipIf(!Activity)('inside Activity', () => {
    const Wrapper = Activity!;

    it.each([{ reactStrictMode: true }, { reactStrictMode: false }])(
      'keeps what a child says when hidden content is shown again, with %o',
      async (config) => {
        const { rerender } = render(
          <Wrapper mode="visible">
            <Parent text="one" />
          </Wrapper>,
          config,
        );
        expect(messages(status())).toEqual(['one']);

        rerender(
          <Wrapper mode="hidden">
            <Parent text="one" />
          </Wrapper>,
        );
        // Long enough for what is waiting after a cleanup to be given up on.
        await act(async () => {});
        expect(hosts()).toHaveLength(0);

        rerender(
          <Wrapper mode="visible">
            <Parent text="one" />
          </Wrapper>,
        );

        expect(messages(status())).toEqual(['one']);
        expect(hosts()).toHaveLength(1);
      },
    );
  });

  it('still drops a message a child sends after everything has unmounted', async () => {
    const { announce, unmount } = mount();
    unmount();

    announce('late');
    // Let the replay window close: after it, nothing is left to start the hook again.
    await act(async () => {});
    announce('later');
    act(() => void vi.advanceTimersByTime(10_000));

    expect(hosts()).toHaveLength(0);
  });

  // HL-35: a message sent after the component has gone must not make or fill a region.
  it('does nothing once its component has unmounted, however late a message is sent', () => {
    const { announce, unmount } = mount();
    unmount();

    announce('Too late');
    announce('Too late', 'assertive');
    act(() => void vi.advanceTimersByTime(10_000));

    expect(hosts()).toHaveLength(0);
  });

  it('writes nothing for a component that has gone, while another still uses the regions', () => {
    const first = mount();
    const second = mount();
    first.unmount();

    first.announce('From the past');
    second.announce('Present');

    expect(messages(status())).toEqual(['Present']);
    second.unmount();
    expect(hosts()).toHaveLength(0);
  });

  it('leaves exactly one pair behind in StrictMode, which mounts everything twice', () => {
    mount();

    expect(hosts()).toHaveLength(1);
    expect(document.querySelectorAll('[role="status"]')).toHaveLength(1);
  });

  it('gives back the same function every time', () => {
    const { result, rerender } = mount();
    const before = result.current;

    rerender(undefined);

    expect(result.current).toBe(before);
  });

  describe('with a container', () => {
    it('puts the regions inside it, and not in the page', () => {
      const dialog = document.body.appendChild(document.createElement('dialog'));
      const { announce } = mount({ container: dialog });

      expect(dialog.querySelectorAll('[role="status"]')).toHaveLength(1);
      expect(topLevel()).toHaveLength(0);

      announce('Opened');
      expect(messages(dialog.querySelector('[role="status"]') as HTMLElement)).toEqual(['Opened']);
    });

    it('moves them when the container arrives later or changes', () => {
      const dialog = document.body.appendChild(document.createElement('dialog'));
      const { rerender } = mount();
      expect(topLevel()).toHaveLength(1);

      rerender({ container: dialog });

      expect(topLevel()).toHaveLength(0);
      expect(dialog.querySelectorAll('[data-hooklink-live]')).toHaveLength(1);
    });

    it('makes the regions again if the page has replaced the container content', () => {
      const dialog = document.body.appendChild(document.createElement('div'));
      dialog.append(document.createElement('p'));
      const { announce } = mount({ container: dialog });

      // React does this to an element whose children change from elements to text.
      dialog.textContent = 'now only text';
      announce('Still heard');

      expect(messages(dialog.querySelector('[role="status"]') as HTMLElement)).toEqual(['Still heard']);
    });

    it('removes the regions with the last component using it', () => {
      const dialog = document.body.appendChild(document.createElement('div'));
      const { unmount } = mount({ container: dialog });

      unmount();

      expect(dialog.querySelectorAll('[data-hooklink-live]')).toHaveLength(0);
    });
  });

  it('can be used from a component that renders again and again', () => {
    function Counter() {
      const say = useAnnouncer();
      const [count, setCount] = useState(0);

      return (
        <button
          onClick={() => {
            setCount(count + 1);
            say(`Count is ${count + 1}`);
          }}
        >
          add
        </button>
      );
    }
    render(<Counter />);

    act(() => screen.getByText('add').click());
    act(() => screen.getByText('add').click());

    expect(messages(status())).toEqual(['Count is 1', 'Count is 2']);
  });
});
