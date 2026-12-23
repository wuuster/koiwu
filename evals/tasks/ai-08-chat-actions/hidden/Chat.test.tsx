import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test } from 'vitest';
import { Chat } from '../src/Chat';
import { responses } from '../src/useChat';

beforeEach(() => void (responses.length = 0));

function ask(question: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /question|ask/i }), { target: { value: question } });
  fireEvent.click(screen.getByRole('button', { name: /^ask/i }));
}

const button = (name: RegExp) => screen.findByRole('button', { name }, { timeout: 5000 });
async function answer(name: RegExp) {
  render(<Chat />);
  ask('Tidy up the reports');
  const found = await button(name);
  expect(document.body.textContent).toContain('I can remove the old report.');
  expect(document.body.textContent).toContain('reports/q3.pdf');
  expect(responses).toEqual([]);
  fireEvent.click(found);
}

test('allowing answers the request', async () => {
  await answer(/^(approve|allow|confirm|yes|delete)/i);
  await waitFor(() => expect(responses).toEqual([{ id: 'approval-7', approved: true }]));
});

test('refusing answers it too', async () => {
  await answer(/(deny|cancel|reject|keep|don.t|do not|^no)/i);
  await waitFor(() => expect(responses).toEqual([{ id: 'approval-7', approved: false }]));
});
