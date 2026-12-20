import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { FilterDrawer } from '../src/FilterDrawer';

const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));
const locked = () => document.documentElement.style.overflow === 'hidden' || document.body.style.overflow === 'hidden';
const inertOutside = () => !!screen.getByText('Elsewhere').closest('[inert]');

test('locks scrolling and makes the rest inert while open', async () => {
  render(
    <>
      <p>Elsewhere</p>
      <FilterDrawer />
    </>,
  );
  expect(locked()).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
  await flush();
  const panel = screen.getByRole('dialog', { name: 'Filters' });
  expect(locked()).toBe(true);
  expect(inertOutside()).toBe(true);
  expect(panel.closest('[inert]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await flush();
  expect(locked()).toBe(false);
  expect(inertOutside()).toBe(false);
});
