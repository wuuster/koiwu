import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { CopyLink } from '../src/CopyLink';

afterEach(() => vi.restoreAllMocks());

function clipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
}

test('copies, says so, then goes back', async () => {
  const writeText = vi.fn(() => Promise.resolve());
  clipboard(writeText);
  render(<CopyLink url="https://example.com/a" />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
  await screen.findByRole('button', { name: 'Copied' });
  expect(writeText).toHaveBeenCalledWith('https://example.com/a');
  await waitFor(() => screen.getByRole('button', { name: 'Copy link' }), { timeout: 3500 });
});

test('says when copying failed', async () => {
  clipboard(() => Promise.reject(new Error('denied')));
  render(<CopyLink url="https://example.com/a" />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
  await screen.findByRole('button', { name: 'Could not copy' });
});
