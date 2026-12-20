import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { UsernameField } from '../src/UsernameField';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const typeName = (value: string) => fireEvent.change(screen.getByLabelText(/^Username\b/), { target: { value } });

test('checks length at once and the server after a pause', async () => {
  const isTaken = vi.fn(() => Promise.resolve(true));
  render(<UsernameField isTaken={isTaken} />);
  typeName('ab');
  await wait(0);
  expect(screen.getByText('Use at least 3 characters')).toBeTruthy();
  typeName('abc');
  await wait(200);
  expect(isTaken).not.toHaveBeenCalled();
  await wait(200);
  expect(isTaken).toHaveBeenCalledTimes(1);
  expect(isTaken.mock.calls[0]![0]).toBe('abc');
  await wait(0);
  expect(screen.getByText('That name is taken')).toBeTruthy();
});

test('never shows an old answer for a new name', async () => {
  const answers: Array<(taken: boolean) => void> = [];
  const isTaken = vi.fn(() => new Promise<boolean>((resolve) => answers.push(resolve)));
  render(<UsernameField isTaken={isTaken} />);
  typeName('kim1');
  await wait(400);
  expect(screen.getByText('Checking…')).toBeTruthy();
  typeName('kim22');
  await wait(400);
  expect(isTaken).toHaveBeenCalledTimes(2);
  await act(async () => answers[1]!(false));
  await wait(0);
  expect(screen.getByText('Available')).toBeTruthy();
  await act(async () => answers[0]!(true));
  await wait(0);
  expect(screen.queryByText('That name is taken')).toBeNull();
  expect(screen.getByText('Available')).toBeTruthy();
});
