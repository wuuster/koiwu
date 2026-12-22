import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { DeleteDialog } from '../src/DeleteDialog';

const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

async function open() {
  render(<DeleteDialog onDelete={() => {}} />);
  const trigger = screen.getByRole('button', { name: 'Delete file' });
  trigger.focus();
  fireEvent.click(trigger);
  await flush();
  const dialog = screen.getByRole('dialog', { name: 'Delete this file?' });
  return { trigger, dialog };
}

test('moves focus in and keeps Tab inside', async () => {
  const { dialog } = await open();
  expect(dialog.contains(document.activeElement)).toBe(true);
  const last = screen.getByRole('button', { name: 'Delete' });
  last.focus();
  fireEvent.keyDown(last, { key: 'Tab' });
  await flush();
  expect(dialog.contains(document.activeElement)).toBe(true);
  expect(document.activeElement).not.toBe(last);
  const first = screen.getByRole('button', { name: 'Cancel' });
  first.focus();
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
  await flush();
  expect(dialog.contains(document.activeElement)).toBe(true);
  expect(document.activeElement).not.toBe(first);
});

test('Escape closes it and focus goes back', async () => {
  const { trigger } = await open();
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
  await flush();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

test('Delete deletes, closes and gives focus back', async () => {
  const onDelete = vi.fn();
  render(<DeleteDialog onDelete={onDelete} />);
  const trigger = screen.getByRole('button', { name: 'Delete file' });
  trigger.focus();
  fireEvent.click(trigger);
  await flush();
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  await flush();
  expect(onDelete).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
