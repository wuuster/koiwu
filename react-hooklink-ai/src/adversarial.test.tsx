// Edge cases found in review: what arrives all at once, twice, out of order or after the fact.
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import pkg from '../package.json';
import { MessageList, type Message, type MessagePart } from './MessageList';
import { useFormSuggestions } from './useFormSuggestions';
import { useStickToBottom } from './useStickToBottom';
import { useTextStream } from './useTextStream';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const run = (ms = 500) => act(() => vi.advanceTimersByTimeAsync(ms));
const said = () => [...document.querySelectorAll('[role="status"]')].map((el) => el.textContent).join('|');
const alerts = () => [...document.querySelectorAll('[role="alert"]')].map((el) => el.textContent).join('|');
const times = (text: string) => said().split(text).length - 1;

const text = (t: string): MessagePart => ({ type: 'text', text: t });
const tool = (id = 't', state: 'running' | 'done' = 'running'): MessagePart => ({ type: 'tool', call: { id, name: 'read', input: {}, state } });
const answer = (...parts: MessagePart[]): Message[] => [{ id: 'a', role: 'assistant', parts }];

describe('MessageList speech, when updates are batched', () => {
  it('speaks a sentence that first appears together with its tool call', async () => {
    const view = render(<MessageList messages={[]} status="streaming" />, { wrapper: StrictMode });
    view.rerender(<MessageList messages={answer(text('I will read it.'), tool())} status="streaming" />);
    await run();
    expect(times('I will read it.')).toBe(1);
  });

  it('speaks it when the tool call and the end of the stream arrive in one update', async () => {
    const view = render(<MessageList messages={[]} status="streaming" />);
    view.rerender(<MessageList messages={answer(text('Checking.'), tool())} status="done" />);
    await run();
    expect(times('Checking.')).toBe(1);
  });

  it('stays quiet for history that mounts with a tool call, or is loaded later', async () => {
    const mounted = render(<MessageList messages={answer(text('Old news.'), tool('t', 'done'))} status="streaming" />, { wrapper: StrictMode });
    await run();
    mounted.unmount();
    const later = render(<MessageList messages={[]} status="done" />);
    later.rerender(<MessageList messages={answer(text('Older news.'), tool('t', 'done'), text('The end.'))} status="done" />);
    await run();
    expect(said()).not.toContain('news');
    expect(said()).not.toContain('The end.');
  });

  it('says each sentence once across text, tool, text', async () => {
    const view = render(<MessageList messages={answer(text(''))} status="streaming" />, { wrapper: StrictMode });
    for (const parts of [[text('First.')], [text('First.'), tool()], [text('First.'), tool('t', 'done'), text('')], [text('First.'), tool('t', 'done'), text('Second.')]]) {
      view.rerender(<MessageList messages={answer(...parts)} status="streaming" />);
      await run();
    }
    view.rerender(<MessageList messages={answer(text('First.'), tool('t', 'done'), text('Second.'))} status="done" />);
    await run();
    expect([times('First.'), times('Second.'), times('Answer finished')]).toEqual([1, 1, 1]);
  });

  it('does not read the previous answer again when the next question is sent', async () => {
    const view = render(<MessageList messages={answer(text(''))} status="streaming" />);
    view.rerender(<MessageList messages={answer(text('Once only. '))} status="streaming" />);
    view.rerender(<MessageList messages={answer(text('Once only. '))} status="done" />);
    const asked: Message[] = [...answer(text('Once only. ')), { id: 'u', role: 'user', parts: [text('More?')] }];
    view.rerender(<MessageList messages={asked} status="streaming" />);
    await run();
    expect(times('Once only.')).toBe(1);
  });
});

describe('MessageList failure', () => {
  it('says a failure once, not once per part, and takes it away on retry', async () => {
    const parts = [text('Half an answer.'), tool(), text('More')];
    const view = render(<MessageList messages={answer(...parts)} status="streaming" />);
    view.rerender(<MessageList messages={answer(...parts)} status="error" />);
    await run();
    expect(alerts().split('The answer failed').length - 1).toBe(1);
    view.rerender(<MessageList messages={answer(...parts)} status="streaming" />);
    expect(view.container.querySelector('[data-hl-part="error"]')).toBeNull();
  });

  it('shows the row but stays silent with announcements off, and takes your words', () => {
    const view = render(<MessageList messages={[]} status="error" announce="off" labels={{ error: 'Det gikk galt' }} />);
    const row = view.container.querySelector('[data-hl-part="error"]')!;
    expect(row.textContent).toBe('Det gikk galt');
    expect(row.getAttribute('role')).toBeNull();
  });
});

describe('useFormSuggestions, when things overlap', () => {
  const fields = { city: { label: 'City' } };
  const hook = (model: () => Promise<unknown>, extra: { errorMessage?: string } = {}) => renderHook(() => useFormSuggestions(fields, { model, onAccept: () => {}, getValue: () => '', ...extra }), { wrapper: StrictMode });

  it('says nothing about a request that was reset, replaced or unmounted before it failed', async () => {
    const fail: Array<(reason: Error) => void> = [];
    const view = hook(() => new Promise((_, reject) => fail.push(reject)));
    act(() => void view.result.current.suggest('a'));
    act(() => view.result.current.reset());
    act(() => void view.result.current.suggest('b'));
    act(() => void view.result.current.suggest('c'));
    await act(async () => fail.slice(0, 2).forEach((f) => f(new Error('old'))));
    view.unmount();
    await act(async () => fail[2]!(new Error('gone')));
    await run();
    expect(alerts()).not.toContain('The suggestions failed');
  });

  it('can be told to say nothing on failure', async () => {
    const view = hook(() => Promise.reject(new Error('x')), { errorMessage: '' });
    await act(() => view.result.current.suggest(''));
    await run();
    expect(view.result.current.status).toBe('error');
    expect(alerts()).not.toContain('failed');
  });

  it('names the button from what the README example shows', async () => {
    const view = hook(async () => ({ city: 'Boston' }));
    await act(() => view.result.current.suggest(''));
    function Button() {
      return <button {...view.result.current.acceptProps('city')}>Use {view.result.current.suggestions.city}</button>;
    }
    render(<Button />);
    const button = screen.getByRole('button', { name: /^Use Boston/ });
    expect(button.getAttribute('aria-label')!.startsWith(button.textContent!)).toBe(true);
  });
});

describe('useStickToBottom, against small movements', () => {
  it('lets go on a move of a few pixels, ignores growth, and sticks again on the way down', async () => {
    const element = document.createElement('div');
    document.body.append(element);
    let height = 1000;
    for (const [key, get] of [['scrollHeight', () => height], ['clientHeight', () => 100]] as const) Object.defineProperty(element, key, { configurable: true, get });
    const view = renderHook(() => useStickToBottom());
    act(() => view.result.current.ref(element));
    const scroll = (to: number) => {
      element.scrollTop = to;
      act(() => void fireEvent.scroll(element));
    };
    element.scrollTop = 900;
    act(() => void fireEvent.scroll(element));
    scroll(895);
    expect(view.result.current.atBottom).toBe(false);
    height = 1200;
    await act(async () => void element.append(document.createElement('p')));
    await run(50);
    expect(element.scrollTop).toBe(895);
    scroll(1090); // moving down, within the threshold of the end
    expect(view.result.current.atBottom).toBe(true);
    height = 600; // a shorter conversation clamps the position: still at the end
    scroll(500);
    expect(view.result.current.atBottom).toBe(true);
    act(() => view.result.current.ref(null));
    element.remove();
  });

  it('lets go on the wheel or an upward key, but not on zoom, downward moves or keys in a field', () => {
    const element = document.createElement('div');
    const field = document.createElement('input');
    element.append(field);
    document.body.append(element);
    let height = 100;
    for (const [key, get] of [['scrollHeight', () => height], ['clientHeight', () => 100]] as const) Object.defineProperty(element, key, { configurable: true, get });
    const view = renderHook(() => useStickToBottom());
    act(() => view.result.current.ref(element));
    const left = (fire: () => void) => {
      act(() => view.result.current.scrollToBottom());
      act(() => void fire());
      return !view.result.current.atBottom;
    };
    expect(left(() => fireEvent.wheel(element, { deltaY: -5 }))).toBe(false); // nothing to scroll
    height = 1000;
    expect(left(() => fireEvent.wheel(element, { deltaY: -5 }))).toBe(true);
    expect(left(() => fireEvent.wheel(element, { deltaY: 5 }))).toBe(false);
    expect(left(() => fireEvent.wheel(element, { deltaY: -5, ctrlKey: true }))).toBe(false);
    for (const key of ['Home', 'PageUp', 'ArrowUp']) expect(left(() => fireEvent.keyDown(element, { key })), key).toBe(true);
    expect(left(() => fireEvent.keyDown(element, { key: 'End' }))).toBe(false);
    expect(left(() => fireEvent.keyDown(field, { key: 'Home' }))).toBe(false);
    act(() => view.result.current.ref(null));
    element.remove();
  });

  it('does not pull the reader back when text arrives before their scroll is reported', async () => {
    const element = document.createElement('div');
    document.body.append(element);
    for (const [key, value] of [['scrollHeight', 1000], ['clientHeight', 100]] as const) Object.defineProperty(element, key, { configurable: true, value });
    const view = renderHook(() => useStickToBottom());
    act(() => view.result.current.ref(element));
    element.scrollTop = 700; // no scroll event yet
    await act(async () => void element.append(document.createElement('p')));
    await run(50);
    expect(element.scrollTop).toBe(700);
    expect(view.result.current.atBottom).toBe(false);
    act(() => view.result.current.scrollToBottom());
    expect(view.result.current.atBottom).toBe(true);
    act(() => view.result.current.ref(null));
    element.remove();
  });
});

describe('useTextStream, stopped before the source answers', () => {
  it('cancels a stream that arrives after stop, without waiting for its first chunk', async () => {
    const cancelled = vi.fn();
    let give!: (stream: ReadableStream<string>) => void;
    const view = renderHook(() => useTextStream());
    act(() => void view.result.current.start(() => new Promise((done) => (give = done))));
    act(() => view.result.current.stop());
    await act(async () => give(new ReadableStream<string>({ cancel: cancelled })));
    await run();
    expect(cancelled).toHaveBeenCalled();
    expect(view.result.current).toMatchObject({ stopped: true, status: 'done', text: '' });
  });
});

describe('the package', () => {
  it('has a command named like itself, which is the one npx runs', () => {
    expect(pkg.bin[pkg.name.split('/')[1] as 'react-hooklink-ai']).toBe(pkg.bin['hooklink-mcp']);
  });

  it('asks for the versions its pieces rely on', () => {
    expect(pkg.peerDependencies['@koiwu/react-hooklink']).toBe('^1.5.0');
    expect(pkg.peerDependencies['@koiwu/react-hooklink-data']).toBe('^0.2.1');
  });

  it('keeps Jump to latest focus on the list when pressed twice in a row', () => {
    const view = render(<MessageList messages={answer(text('x'))} />);
    const scroller = screen.getByRole('region', { name: 'Conversation' });
    for (const [key, value] of [['scrollHeight', 900], ['clientHeight', 100]] as const) Object.defineProperty(scroller, key, { configurable: true, value });
    for (let i = 0; i < 2; i++) {
      scroller.scrollTop = 800;
      act(() => void fireEvent.scroll(scroller));
      scroller.scrollTop = 0;
      act(() => void fireEvent.scroll(scroller));
      fireEvent.click(screen.getByRole('button', { name: 'Jump to latest' }));
      expect(document.activeElement).toBe(scroller);
    }
    view.unmount();
  });
});
