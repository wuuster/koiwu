import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { SignupForm } from '../src/SignupForm';

const describedText = (input: HTMLElement) =>
  (input.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');

test('shows a message on blur, tied to the input', async () => {
  render(<SignupForm onSubmit={() => {}} />);
  const email = screen.getByLabelText(/^Email\b/);
  fireEvent.change(email, { target: { value: 'nobody' } });
  fireEvent.blur(email);
  await waitFor(() => expect(email.getAttribute('aria-invalid')).toBe('true'));
  expect(describedText(email)).toContain('Enter an email address');
});

test('moves focus to the first invalid field after a failed submit', async () => {
  const onSubmit = vi.fn();
  render(<SignupForm onSubmit={onSubmit} />);
  fireEvent.change(screen.getByLabelText(/^Email\b/), { target: { value: 'a@b.co' } });
  fireEvent.change(screen.getByLabelText(/^Password\b/), { target: { value: 'short' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(/^Password\b/)));
  expect(describedText(screen.getByLabelText(/^Password\b/))).toContain('Use at least 8 characters');
  expect(onSubmit).not.toHaveBeenCalled();
});

test('sends valid values', async () => {
  const onSubmit = vi.fn();
  render(<SignupForm onSubmit={onSubmit} />);
  fireEvent.change(screen.getByLabelText(/^Email\b/), { target: { value: 'a@b.co' } });
  fireEvent.change(screen.getByLabelText(/^Password\b/), { target: { value: 'long enough' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  expect(onSubmit.mock.calls[0]![0]).toEqual({ email: 'a@b.co', password: 'long enough' });
});
