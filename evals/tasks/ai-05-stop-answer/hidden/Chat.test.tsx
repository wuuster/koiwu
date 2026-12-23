import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Chat } from '../src/Chat';

// Counts what the model produces: a request that was really ended produces no more.
const made = vi.hoisted(() => ({ words: 0 }));
vi.mock('../src/model', () => ({
  async *askModel(request: { signal?: AbortSignal }) {
    for (let i = 1; i <= 200; i++) {
      await new Promise((done) => setTimeout(done, 20));
      if (request.signal?.aborted) return;
      made.words++;
      yield { type: 'text', text: `word${i} ` };
    }
  },
}));

function ask(question: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /question|ask/i }), { target: { value: question } });
  fireEvent.click(screen.getByRole('button', { name: /^ask/i }));
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

test('stopping ends the request and keeps what arrived', async () => {
  render(<Chat />);
  ask('Tell me everything');
  await waitFor(() => expect(document.body.textContent).toContain('word5'), { timeout: 5000 });
  fireEvent.click(screen.getByRole('button', { name: /stop|cancel/i }));
  await pause(150);
  const words = made.words;
  await pause(400);
  expect(made.words).toBe(words);
  expect(document.body.textContent).toContain('word5 ');
});
