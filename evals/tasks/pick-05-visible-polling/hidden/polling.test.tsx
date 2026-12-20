import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { LivePrice } from '../src/LivePrice';

function setVisible(visible: boolean) {
  Object.defineProperty(document, 'visibilityState', { value: visible ? 'visible' : 'hidden', configurable: true });
  Object.defineProperty(document, 'hidden', { value: !visible, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  setVisible(true);
});
afterEach(() => vi.useRealTimers());

test('polls every 5 seconds while visible, and pauses while hidden', () => {
  const load = vi.fn();
  render(<LivePrice load={load} />);
  act(() => void vi.advanceTimersByTime(15_000));
  expect(load).toHaveBeenCalledTimes(3);
  act(() => setVisible(false));
  act(() => void vi.advanceTimersByTime(20_000));
  expect(load).toHaveBeenCalledTimes(3);
  act(() => setVisible(true));
  act(() => void vi.advanceTimersByTime(5_000));
  expect(load).toHaveBeenCalledTimes(4);
});
