import axe from 'axe-core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Gallery } from './Gallery';

// What jsdom can tell: names, roles, labels, ids and ARIA use. Colour contrast, target size and
// focus order need a real browser, and are checked there.
async function violations(container: Element) {
  const { violations } = await axe.run(container, {
    runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
    rules: { 'color-contrast': { enabled: false }, 'target-size': { enabled: false } },
  });
  return violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target) }));
}

describe('accessibility', () => {
  it('the check itself finds a problem when there is one', async () => {
    const { container } = render(<input />);
    expect((await violations(container)).map((found) => found.id)).toContain('label');
  });

  it('a form made of every component has no violations axe can find without a browser', async () => {
    const { container } = render(<Gallery />);
    expect(await violations(container)).toEqual([]);
  });

  it('and none while it shows messages and the summary', async () => {
    const { container } = render(<Gallery invalid />);
    await act(async () => void fireEvent.click(screen.getByText('Send')));
    await act(async () => {});
    expect(screen.getByRole('region', { name: 'There is a problem' })).toBeTruthy();
    expect(await violations(container)).toEqual([]);
  });
});
