import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SearchBox } from '../src/SearchBox';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const q = () => new URLSearchParams(window.location.search).get('q');

test('waits for typing to stop, then searches and puts the query in the URL', () => {
  const onSearch = vi.fn();
  render(<SearchBox onSearch={onSearch} />);
  const input = screen.getByLabelText(/^Search\b/) as HTMLInputElement;
  fireEvent.change(input, { target: { value: 'ap' } });
  act(() => void vi.advanceTimersByTime(100));
  fireEvent.change(input, { target: { value: 'apple' } });
  act(() => void vi.advanceTimersByTime(250));
  expect(onSearch).not.toHaveBeenCalledWith('apple');
  expect(q()).not.toBe('apple');
  act(() => void vi.advanceTimersByTime(100));
  expect(onSearch).toHaveBeenLastCalledWith('apple');
  expect(onSearch).not.toHaveBeenCalledWith('ap');
  expect(q()).toBe('apple');
});

test('starts from the query in the URL', () => {
  window.history.replaceState(null, '', '/?q=pear');
  render(<SearchBox onSearch={() => {}} />);
  expect((screen.getByLabelText(/^Search\b/) as HTMLInputElement).value).toBe('pear');
});
