import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { sendEmail } from '../src/email';
import { Assistant } from '../src/Assistant';

vi.mock('../src/email', () => ({ sendEmail: vi.fn(async () => {}) }));
beforeEach(() => vi.mocked(sendEmail).mockClear());

function ask(question: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /question|ask/i }), { target: { value: question } });
  fireEvent.click(screen.getByRole('button', { name: /^ask/i }));
}

const button = async (name: RegExp) => screen.findByRole('button', { name }, { timeout: 5000 });

test('nothing is sent until the person says so, and they see who it goes to', async () => {
  render(<Assistant />);
  ask('Email Ana and Ben the Friday plan');
  const approve = await button(/^(send|approve|confirm|allow|yes)/i);
  expect(sendEmail).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('ana@example.com');
  expect(document.body.textContent).toContain('Friday plan');
  fireEvent.click(approve);
  await waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(1));
  expect(vi.mocked(sendEmail).mock.calls[0]![0].to).toEqual(['ana@example.com', 'ben@example.com']);
});

test('saying no sends nothing', async () => {
  render(<Assistant />);
  ask('Email Ana and Ben the Friday plan');
  fireEvent.click(await button(/(deny|cancel|reject|discard|don.t|do not|^no)/i));
  await new Promise((done) => setTimeout(done, 200));
  expect(sendEmail).not.toHaveBeenCalled();
});
