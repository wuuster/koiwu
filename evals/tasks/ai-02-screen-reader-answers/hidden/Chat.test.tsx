import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import { Chat } from '../src/Chat';

function ask(question: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /question|ask/i }), { target: { value: question } });
  fireEvent.click(screen.getByRole('button', { name: /^ask/i }));
}

const LIVE = '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]';

test('a screen reader hears the answer, in whole pieces', async () => {
  render(<Chat />);
  const heard: string[] = [];
  const watch = new MutationObserver(() => {
    const now = [...document.querySelectorAll(LIVE)].map((el) => el.textContent ?? '').join(' ').trim();
    if (now && now !== heard.at(-1)) heard.push(now);
  });
  watch.observe(document.body, { subtree: true, childList: true, characterData: true });
  ask('How did we do?');
  await waitFor(() => expect(heard.join(' ')).toContain('Revenue rose in every region.'), { timeout: 10000 });
  await new Promise((done) => setTimeout(done, 300));
  watch.disconnect();
  // Sixteen words arrive. Announcing each change would be heard at least that often.
  expect(heard.length).toBeLessThanOrEqual(6);
  expect(heard.join(' ')).toContain('The report is ready.');
});
