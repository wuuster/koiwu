import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { FormatToolbar } from '../src/FormatToolbar';

const button = (name: string) => screen.getByRole('button', { name });
const tabbable = () => screen.getAllByRole('button').filter((b) => b.tabIndex >= 0).map((b) => b.textContent);
const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k });

test('is one Tab stop that the arrow keys move through', () => {
  const onCommand = vi.fn();
  render(<FormatToolbar onCommand={onCommand} />);
  expect(screen.getByRole('toolbar', { name: 'Formatting' })).toBeTruthy();
  expect(tabbable()).toEqual(['Bold']);
  button('Bold').focus();
  key('ArrowRight');
  expect(document.activeElement).toBe(button('Italic'));
  expect(tabbable()).toEqual(['Italic']);
  key('End');
  expect(document.activeElement).toBe(button('Strike'));
  key('ArrowRight');
  expect(document.activeElement).toBe(button('Bold'));
  key('ArrowLeft');
  expect(document.activeElement).toBe(button('Strike'));
  key('Home');
  expect(document.activeElement).toBe(button('Bold'));
  fireEvent.click(button('Underline'));
  expect(onCommand).toHaveBeenCalledWith('underline');
});
