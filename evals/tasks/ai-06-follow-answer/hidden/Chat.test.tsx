import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, expect, test } from 'vitest';
import { Chat } from '../src/Chat';

// jsdom lays nothing out. Here every element is a 100px window on content as tall as its text is long.
const tops = new WeakMap<Element, number>();
const height = (el: Element) => (el.textContent ?? '').length * 2;
const move = (el: Element, top: number) => tops.set(el, Math.max(0, Math.min(top, height(el) - 100)));

beforeAll(() => {
  Object.defineProperties(HTMLElement.prototype, {
    clientHeight: { configurable: true, get: () => 100 },
    offsetHeight: { configurable: true, get: () => 100 },
    scrollHeight: { configurable: true, get(this: Element) { return Math.max(100, height(this)); } },
    scrollTop: { configurable: true, get(this: Element) { return tops.get(this) ?? 0; }, set(this: Element, top: number) { move(this, top); } },
  });
  const to = function (this: Element, x?: number | ScrollToOptions, y?: number) {
    move(this, typeof x === 'object' ? (x.top ?? 0) : (y ?? 0));
  };
  HTMLElement.prototype.scrollTo = to as never;
  HTMLElement.prototype.scroll = to as never;
  HTMLElement.prototype.scrollBy = function (this: Element, x?: number | ScrollToOptions, y?: number) {
    move(this, (tops.get(this) ?? 0) + (typeof x === 'object' ? (x.top ?? 0) : (y ?? 0)));
  } as never;
  HTMLElement.prototype.scrollIntoView = function (this: Element) {
    for (let el = this.parentElement; el; el = el.parentElement) move(el, height(el));
  };
});

function ask(question: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /question|ask/i }), { target: { value: question } });
  fireEvent.click(screen.getByRole('button', { name: /^ask/i }));
}

const pause = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
const arrived = (text: string) => waitFor(() => expect(document.body.textContent).toContain(text), { timeout: 8000 });

/** The element around the answer that has been scrolled. */
function scroller(): Element | null {
  const all = [...document.body.querySelectorAll('*')].filter((el) => el.textContent?.includes('Line 1 of') && (tops.get(el) ?? 0) > 0);
  return all.at(-1) ?? null;
}

test('the newest text stays in view until the person scrolls up', async () => {
  render(<Chat />);
  ask('Go on');
  await arrived('Line 10 of');
  await pause(150);
  const box = scroller();
  expect(box).not.toBeNull();
  expect(height(box!) - 100 - box!.scrollTop).toBeLessThanOrEqual(120);
  fireEvent.wheel(box!, { deltaY: -500 });
  act(() => {
    box!.scrollTop = 0;
    fireEvent.scroll(box!);
  });
  await arrived('Line 30 of');
  await pause(300);
  expect(box!.scrollTop).toBe(0);
});
