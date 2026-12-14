import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useElement } from './useElement';

function Box({ show }: { show: boolean }) {
  const [element, ref] = useElement<HTMLDivElement>();

  return (
    <>
      <output>{element ? element.dataset.name : 'none'}</output>
      {show && <div ref={ref} data-name="box" />}
    </>
  );
}

describe('useElement', () => {
  it('reports the node when it appears and when it goes away', () => {
    const { rerender } = render(<Box show={false} />);
    expect(screen.getByRole('status').textContent).toBe('none');

    rerender(<Box show />);
    expect(screen.getByRole('status').textContent).toBe('box');

    rerender(<Box show={false} />);
    expect(screen.getByRole('status').textContent).toBe('none');
  });
});
