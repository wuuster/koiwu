import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import { ResultsFilter } from '../src/ResultsFilter';

const spoken = () =>
  [...document.querySelectorAll('[aria-live], [role="status"], [role="log"]')]
    .filter((el) => el.getAttribute('aria-live') !== 'off')
    .map((el) => el.textContent ?? '')
    .join(' | ');

test('says how many results there are, without moving focus', async () => {
  render(<ResultsFilter items={['Apple', 'Apricot', 'Banana', 'Cherry']} />);
  const input = screen.getByRole('textbox', { name: /^Filter/ });
  input.focus();
  fireEvent.change(input, { target: { value: 'ap' } });
  await waitFor(() => expect(spoken()).toContain('2 results'));
  fireEvent.change(input, { target: { value: 'ban' } });
  await waitFor(() => expect(spoken()).toContain('1 result'));
  fireEvent.change(input, { target: { value: 'zz' } });
  await waitFor(() => expect(spoken()).toContain('No results'));
  expect(document.activeElement).toBe(input);
  expect(screen.queryAllByRole('listitem')).toHaveLength(0);
});
