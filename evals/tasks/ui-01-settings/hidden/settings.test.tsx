import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Settings } from '../src/Settings';

test('starts with notifications on and no language', () => {
  render(<Settings onSave={() => {}} />);
  const toggle = screen.getByRole('switch', { name: /Email notifications/ }) as HTMLInputElement;
  expect(toggle.checked).toBe(true);
  expect((screen.getByRole('combobox', { name: /Language/ }) as HTMLSelectElement).value).toBe('');
});

test('lists the problems with links to the fields', async () => {
  const onSave = vi.fn();
  render(<Settings onSave={onSave} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
  const link = await screen.findByRole('link', { name: /Choose a language/ });
  const target = document.getElementById((link.getAttribute('href') ?? '').replace(/^#/, ''));
  expect(target).toBe(screen.getByRole('combobox', { name: /Language/ }));
  expect(onSave).not.toHaveBeenCalled();
});

test('saves the values', async () => {
  const onSave = vi.fn();
  render(<Settings onSave={onSave} />);
  fireEvent.click(screen.getByRole('switch', { name: /Email notifications/ }));
  fireEvent.change(screen.getByRole('combobox', { name: /Language/ }), { target: { value: 'fr' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  expect(onSave.mock.calls[0]![0]).toEqual({ notifications: false, language: 'fr' });
  expect(within(screen.getByRole('combobox', { name: /Language/ })).getByRole('option', { name: 'French' })).toBeTruthy();
});
