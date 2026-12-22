import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Checkout } from '../src/Checkout';

const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));

test('checks each step before moving on, and keeps values when going back', async () => {
  const onSubmit = vi.fn();
  render(<Checkout onSubmit={onSubmit} />);
  expect(screen.getByText(/Step 1 of 3/)).toBeTruthy();
  next();
  await screen.findByText('Enter an email address');
  expect(screen.getByText(/Step 1 of 3/)).toBeTruthy();

  fireEvent.change(screen.getByLabelText(/^Email\b/), { target: { value: 'kim@example.com' } });
  next();
  await screen.findByText(/Step 2 of 3/);
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  await screen.findByText(/Step 1 of 3/);
  expect((screen.getByLabelText(/^Email\b/) as HTMLInputElement).value).toBe('kim@example.com');

  next();
  await screen.findByText(/Step 2 of 3/);
  fireEvent.change(screen.getByLabelText(/^Card\ number\b/), { target: { value: '1234' } });
  next();
  await screen.findByText('Enter the 16 digits of your card');
  fireEvent.change(screen.getByLabelText(/^Card\ number\b/), { target: { value: '4242424242424242' } });
  next();
  await screen.findByText(/Step 3 of 3/);
  expect(screen.getByText(/kim@example\.com/)).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  expect(onSubmit.mock.calls[0]![0]).toEqual({ email: 'kim@example.com', card: '4242424242424242' });
});
