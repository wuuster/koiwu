import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useClickOutside } from './useClickOutside';

function Menu({ open = true, onOutside }: { open?: boolean; onOutside: () => void }) {
  const ref = useClickOutside<HTMLDivElement>(onOutside);

  return (
    <>
      {open && (
        <div ref={ref}>
          <button>inside</button>
        </div>
      )}
      <button>outside</button>
    </>
  );
}

const press = (name: string) => fireEvent.pointerDown(screen.getByText(name));

describe('useClickOutside', () => {
  it('fires only for presses outside the element', () => {
    const onOutside = vi.fn<() => void>();
    render(<Menu onOutside={onOutside} />);

    press('inside');
    expect(onOutside).not.toHaveBeenCalled();

    press('outside');
    expect(onOutside).toHaveBeenCalledTimes(1);
  });

  it('follows an element that appears and disappears', () => {
    const onOutside = vi.fn<() => void>();
    const { rerender } = render(<Menu open={false} onOutside={onOutside} />);
    press('outside');

    rerender(<Menu open onOutside={onOutside} />);
    press('outside');

    rerender(<Menu open={false} onOutside={onOutside} />);
    press('outside');

    expect(onOutside).toHaveBeenCalledTimes(1);
  });

  it('still fires when the pressed element stops propagation', () => {
    const onOutside = vi.fn<() => void>();
    render(<Menu onOutside={onOutside} />);
    screen.getByText('outside').addEventListener('pointerdown', (e) => e.stopPropagation());

    press('outside');

    expect(onOutside).toHaveBeenCalledTimes(1);
  });
});
