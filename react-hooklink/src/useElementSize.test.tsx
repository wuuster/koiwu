import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useElementSize } from './useElementSize';

let report: (width: number, height: number) => void;
const disconnect = vi.fn();

class FakeResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    report = (width, height) =>
      callback(
        [{ borderBoxSize: [{ inlineSize: width, blockSize: height }] } as never],
        this as never,
      );
  }
  observe() {}
  disconnect = disconnect;
}

function Box() {
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  return <div ref={ref}>{`${width}x${height}`}</div>;
}

describe('useElementSize', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reports the measured size and stops watching on unmount', () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    const { unmount } = render(<Box />);
    expect(screen.getByText('0x0')).toBeDefined();

    act(() => report(100, 50));
    expect(screen.getByText('100x50')).toBeDefined();

    disconnect.mockClear();
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it('reports width and height the right way round in vertical writing', () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    vi.stubGlobal('getComputedStyle', () => ({ writingMode: 'vertical-rl' }));
    render(<Box />);

    // Inline size 100 runs down the page here, and block size 50 across it.
    act(() => report(100, 50));

    expect(screen.getByText('50x100')).toBeDefined();
  });

  it('stays at zero where elements cannot be measured', () => {
    render(<Box />);

    expect(screen.getByText('0x0')).toBeDefined();
  });
});
