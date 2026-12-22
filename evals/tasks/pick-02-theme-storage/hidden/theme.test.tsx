import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { ThemeToggle } from '../src/ThemeToggle';

const saved = () => window.localStorage.getItem('theme');

test('switches and saves the theme', () => {
  render(<ThemeToggle />);
  const button = screen.getByRole('button');
  expect(button.textContent).toBe('light');
  fireEvent.click(button);
  expect(button.textContent).toBe('dark');
  expect(['dark', '"dark"']).toContain(saved());
});

test('starts from what was saved', () => {
  window.localStorage.setItem('theme', JSON.stringify('dark'));
  render(<ThemeToggle />);
  expect(screen.getByRole('button').textContent).toBe('dark');
});

test('follows another tab', () => {
  render(<ThemeToggle />);
  act(() => {
    window.localStorage.setItem('theme', JSON.stringify('dark'));
    window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: JSON.stringify('dark'), storageArea: window.localStorage }));
  });
  expect(screen.getByRole('button').textContent).toBe('dark');
});
