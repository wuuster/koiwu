import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NoteEditor } from '../src/NoteEditor';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const typeNote = (value: string) => fireEvent.change(screen.getByLabelText(/^Note\b/), { target: { value } });

test('saves a second after typing stops, with the latest text', async () => {
  const save = vi.fn(() => Promise.resolve());
  render(<NoteEditor save={save} />);
  typeNote('a');
  await wait(500);
  typeNote('ab');
  await wait(900);
  expect(save).not.toHaveBeenCalled();
  await wait(200);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0]![0]).toBe('ab');
  await wait(10);
  expect(screen.getByText('Saved')).toBeTruthy();
});

test('never runs two saves at once', async () => {
  let finish: () => void = () => {};
  const save = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  render(<NoteEditor save={save} />);
  typeNote('one');
  await wait(1100);
  expect(save).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Saving…')).toBeTruthy();
  typeNote('two');
  await wait(1100);
  typeNote('three');
  await wait(1100);
  expect(save).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  await wait(1100);
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.calls[1]![0]).toBe('three');
});

test('Save now saves at once, and a failure says so', async () => {
  const save = vi.fn(() => Promise.reject(new Error('offline')));
  render(<NoteEditor save={save} />);
  typeNote('now');
  fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
  await wait(10);
  expect(save).toHaveBeenCalledWith('now', expect.anything());
  expect(screen.getByText('Not saved')).toBeTruthy();
});
