import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useIntersectionObserver } from './useIntersectionObserver';

let scroll: (isIntersecting: boolean) => void;
const created = vi.fn();

class FakeIntersectionObserver {
  private target: Element | undefined;

  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    created(options);
    scroll = (isIntersecting) =>
      callback([{ target: this.target, isIntersecting } as never], this as never);
  }
  observe(target: Element) {
    this.target = target;
  }
  disconnect() {}
}

function Box({ label }: { label: string }) {
  const { ref, isIntersecting } = useIntersectionObserver<HTMLDivElement>({
    threshold: [0, 0.5],
  });
  return (
    <div ref={ref}>
      {label}: {isIntersecting ? 'in view' : 'out of view'}
    </div>
  );
}

describe('useIntersectionObserver', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('follows the element and keeps its observer across renders', () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    const { rerender } = render(<Box label="one" />);
    expect(screen.getByText('one: out of view')).toBeDefined();
    expect(created).toHaveBeenLastCalledWith(expect.objectContaining({ threshold: [0, 0.5] }));

    act(() => scroll(true));
    expect(screen.getByText('one: in view')).toBeDefined();

    const before = created.mock.calls.length;
    rerender(<Box label="two" />);
    expect(created.mock.calls.length).toBe(before);
  });
});
