import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { PhotoUpload } from '../src/PhotoUpload';

const png = (name: string, size = 1000) => new File([new Uint8Array(size)], name, { type: 'image/png' });
const choose = (files: File[]) => {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
};

test('adds images, turns away what does not fit, and sends the list', async () => {
  const onSubmit = vi.fn();
  render(<PhotoUpload onSubmit={onSubmit} />);
  choose([png('a.png')]);
  await screen.findByText('a.png');
  choose([png('b.png'), new File(['x'], 'notes.txt', { type: 'text/plain' })]);
  await screen.findByText('b.png');
  expect(screen.queryByText('notes.txt')).toBeNull();
  choose([png('huge.png', 3_000_000)]);
  expect(screen.queryByText('huge.png')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  expect(onSubmit.mock.calls[0]![0].map((file: File) => file.name)).toEqual(['a.png', 'b.png']);
});

test('can remove a file', async () => {
  render(<PhotoUpload onSubmit={() => {}} />);
  choose([png('a.png'), png('b.png')]);
  await screen.findByText('a.png');
  const remove = screen.getAllByRole('button').find((button) => /remove/i.test(button.textContent + (button.getAttribute('aria-label') ?? '')) && /a\.png/.test(button.textContent + (button.getAttribute('aria-label') ?? '')));
  expect(remove).toBeTruthy();
  fireEvent.click(remove!);
  await waitFor(() => expect(screen.queryByText('a.png')).toBeNull());
  expect(screen.getByText('b.png')).toBeTruthy();
});
