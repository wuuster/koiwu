import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { Menu } from '../src/Menu';

function open() {
  render(
    <>
      <p>Outside</p>
      <Menu />
    </>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
  expect(screen.getByRole('link', { name: 'Settings' })).toBeTruthy();
}

function pressOn(element: Element) {
  fireEvent.pointerDown(element);
  fireEvent.mouseDown(element);
  fireEvent.pointerUp(element);
  fireEvent.mouseUp(element);
  fireEvent.click(element);
}

test('closes when pressing outside', () => {
  open();
  pressOn(screen.getByText('Outside'));
  expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
});

test('stays open when pressing inside', () => {
  open();
  fireEvent.pointerDown(screen.getByRole('link', { name: 'Sign out' }));
  fireEvent.mouseDown(screen.getByRole('link', { name: 'Sign out' }));
  expect(screen.getByRole('link', { name: 'Settings' })).toBeTruthy();
});

test('closes on Escape', () => {
  open();
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' });
  expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
});

test('the button toggles it', () => {
  open();
  pressOn(screen.getByRole('button', { name: 'Menu' }));
  expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
});
