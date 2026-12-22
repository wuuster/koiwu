import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { InvoiceForm } from '../src/InvoiceForm';

const type = (label: string, value: string) => {
  const input = screen.getByLabelText(new RegExp(`^${label}\\b`));
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

test('does not send an invalid invoice, and says why', async () => {
  const onSubmit = vi.fn();
  render(<InvoiceForm onSubmit={onSubmit} />);
  fireEvent.click(screen.getByRole('button', { name: 'Send invoice' }));
  await screen.findByText('Enter a customer');
  await screen.findByText('Enter an amount');
  expect(onSubmit).not.toHaveBeenCalled();
});

test('adds and removes lines, and sends the values', async () => {
  const onSubmit = vi.fn();
  render(<InvoiceForm onSubmit={onSubmit} />);
  type('Customer', 'Acme');
  type('Description 1', 'Design');
  type('Amount 1', '10.00');
  fireEvent.click(screen.getByRole('button', { name: 'Add line' }));
  type('Description 2', 'Build');
  type('Amount 2', '5.5');
  fireEvent.click(screen.getByRole('button', { name: 'Remove line 1' }));
  expect((screen.getByLabelText(/^Description\ 1\b/) as HTMLInputElement).value).toBe('Build');
  expect(screen.queryByLabelText(/^Description\ 2\b/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Send invoice' }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  expect(onSubmit.mock.calls[0]![0]).toEqual({ customer: 'Acme', lines: [{ description: 'Build', amount: '5.5' }] });
});

test('a message stays with its line', async () => {
  render(<InvoiceForm onSubmit={() => {}} />);
  type('Customer', 'Acme');
  type('Amount 1', '1');
  fireEvent.click(screen.getByRole('button', { name: 'Add line' }));
  type('Amount 2', '1.234');
  await screen.findByText('Enter an amount');
  fireEvent.click(screen.getByRole('button', { name: 'Remove line 1' }));
  expect((screen.getByLabelText(/^Amount\ 1\b/) as HTMLInputElement).value).toBe('1.234');
  await screen.findByText('Enter an amount');
});
