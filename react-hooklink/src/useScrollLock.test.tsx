import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useScrollLock } from './useScrollLock';

const root = document.documentElement;
const { body } = document;

// jsdom has no layout, so give the page a scrollbar of a known width.
function scrollbar({ width = 15, left = false } = {}) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
  Object.defineProperty(root, 'clientWidth', { configurable: true, value: 1024 - width });
  Object.defineProperty(root, 'clientLeft', { configurable: true, value: left ? width : 0 });
}

function Lock({ locked = true }: { locked?: boolean }) {
  useScrollLock(locked);
  return null;
}

describe('useScrollLock', () => {
  beforeEach(() => scrollbar());
  afterEach(() => {
    delete (root as Partial<HTMLElement>).clientWidth;
    delete (root as Partial<HTMLElement>).clientLeft;
    root.removeAttribute('style');
    body.removeAttribute('style');
    document.head.querySelector('style')?.remove();
  });

  it('stops the page scrolling, keeps its width, and puts everything back', () => {
    const { unmount } = render(<Lock />);

    expect(body.style.overflow).toBe('hidden');
    expect(root.style.overflow).toBe('hidden');
    expect(body.style.paddingRight).toBe('15px');

    unmount();

    expect(body.style.overflow).toBe('');
    expect(root.style.overflow).toBe('');
    expect(body.style.paddingRight).toBe('');
  });

  it('adds to padding the page already has, and restores the inline values it replaced', () => {
    body.style.paddingRight = '8px';
    body.style.overflow = 'scroll';
    root.style.overflow = 'auto';
    const { unmount } = render(<Lock />);
    expect(body.style.paddingRight).toBe('23px');

    unmount();

    expect(body.style.paddingRight).toBe('8px');
    expect(body.style.overflow).toBe('scroll');
    expect(root.style.overflow).toBe('auto');
  });

  it('counts padding that comes from a stylesheet', () => {
    document.head.insertAdjacentHTML('beforeend', '<style>body { padding-right: 10px; }</style>');
    const { unmount } = render(<Lock />);
    expect(body.style.paddingRight).toBe('25px');

    unmount();

    expect(body.style.paddingRight).toBe('');
  });

  it('makes up for a scrollbar on the left, as in right-to-left pages', () => {
    scrollbar({ left: true });
    const { unmount } = render(<Lock />);

    expect(body.style.paddingLeft).toBe('15px');
    expect(body.style.paddingRight).toBe('');

    unmount();

    expect(body.style.paddingLeft).toBe('');
  });

  it('adds no padding when the page has no scrollbar to lose', () => {
    scrollbar({ width: 0 });
    render(<Lock />);

    expect(body.style.overflow).toBe('hidden');
    expect(body.style.paddingRight).toBe('');
  });

  it('adds no padding when the page reserves room for the scrollbar', () => {
    root.style.setProperty('scrollbar-gutter', 'stable');
    render(<Lock />);

    expect(body.style.overflow).toBe('hidden');
    expect(body.style.paddingRight).toBe('');
  });

  it.each([
    ['first', 0],
    ['second', 1],
  ])('stays locked until the last lock is released, whichever is released %s', (_order, first) => {
    const a = render(<Lock />);
    const b = render(<Lock />);
    const locks = [a, b];

    locks[first]!.unmount();
    expect(body.style.overflow).toBe('hidden');
    expect(body.style.paddingRight).toBe('15px');

    locks[1 - first]!.unmount();
    expect(body.style.overflow).toBe('');
    expect(body.style.paddingRight).toBe('');
  });

  it('does nothing while `locked` is false, and follows it', () => {
    const { rerender, unmount } = render(<Lock locked={false} />);
    expect(body.style.overflow).toBe('');

    rerender(<Lock locked />);
    expect(body.style.overflow).toBe('hidden');

    rerender(<Lock locked={false} />);
    expect(body.style.overflow).toBe('');

    unmount();
    expect(body.style.overflow).toBe('');
  });

  it('can lock again after every lock has been released', () => {
    render(<Lock />).unmount();
    body.style.overflow = 'scroll';

    const again = render(<Lock />);
    again.unmount();

    // The second round saved what was there then, not what the first round left.
    expect(body.style.overflow).toBe('scroll');
  });
});
