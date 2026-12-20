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
import { ThemeLabel } from '../src/ThemeLabel';

test('follows the system until the person chooses', () => {
  mockMatchMedia(['(prefers-color-scheme:dark)']);
  render(<ThemeLabel />);
  expect(screen.getByText('Theme: dark')).toBeTruthy();
});

test('uses and saves what the person chose', () => {
  mockMatchMedia([]);
  render(<ThemeLabel />);
  expect(screen.getByText('Theme: light')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Use dark' }));
  expect(screen.getByText('Theme: dark')).toBeTruthy();
  expect(window.localStorage.getItem('theme')).toMatch(/dark/);
});
