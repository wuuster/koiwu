import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { CountryPicker } from '../src/CountryPicker';

test('narrows as you type and chooses with the keyboard', () => {
  const onChange = vi.fn();
  render(<CountryPicker onChange={onChange} />);
  const input = screen.getByRole('combobox', { name: /^Country/ });
  fireEvent.change(input, { target: { value: 'ja' } });
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Japan']);
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onChange).toHaveBeenLastCalledWith('jp');
});
