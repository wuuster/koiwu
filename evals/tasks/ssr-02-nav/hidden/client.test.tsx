function mockMatchMedia(matching: string[]) {
  window.matchMedia = ((query: string) => ({
    matches: matching.includes(query.replace(/\s+/g, '')),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { Nav } from '../src/Nav';

test('shows the links on a wide screen', () => {
  mockMatchMedia(['(min-width:768px)']);
  Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
  render(<Nav />);
  expect(screen.getByRole('link', { name: 'Pricing' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
});

test('shows a menu button on a narrow screen', () => {
  mockMatchMedia([]);
  Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true });
  render(<Nav />);
  expect(screen.queryByRole('link', { name: 'Pricing' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
  expect(screen.getByRole('link', { name: 'Pricing' })).toBeTruthy();
});
