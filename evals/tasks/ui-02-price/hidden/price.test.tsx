import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { PriceForm } from '../src/PriceForm';

test('sends the price as a decimal string with two places', async () => {
  const onSubmit = vi.fn();
  render(<PriceForm onSubmit={onSubmit} />);
  fireEvent.change(screen.getByRole('textbox', { name: /^Product name/ }), { target: { value: 'Mug' } });
  const price = screen.getByRole('textbox', { name: /^Price/ });
  fireEvent.change(price, { target: { value: '12.5' } });
  fireEvent.blur(price);
  expect(document.body.textContent).toContain('$');
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  const values = onSubmit.mock.calls[0]![0];
  expect(values).toEqual({ name: 'Mug', price: '12.50' });
  expect(typeof values.price).toBe('string');
});
