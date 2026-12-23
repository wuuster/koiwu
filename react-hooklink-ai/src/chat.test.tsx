import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import axe from 'axe-core';
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fromAISDK, statusFromAISDK } from './fromAISDK';
import { MessageList, type Message } from './MessageList';
import { StreamingText } from './StreamingText';
import { bytes, scriptedStream } from './test-support/stream';
import { useStickToBottom } from './useStickToBottom';
import { useTextStream } from './useTextStream';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const run = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const said = () => [...document.querySelectorAll('[role="status"]')].map((el) => el.textContent).join('');

describe('useTextStream', () => {
  it('joins split characters, throttles renders and ends done', async () => {
    const euro = bytes('5 € now');
    let renders = 0;
    const hook = renderHook(() => (renders++, useTextStream({ throttleMs: 100 })), { wrapper: StrictMode });
    act(() => {
      void hook.result.current.start((signal) => scriptedStream([{ after: 10, bytes: euro.slice(0, 3) }, { after: 10, bytes: euro.slice(3, 4) }, { after: 500, bytes: euro.slice(4) }], signal));
    });
    expect(hook.result.current.status).toBe('streaming');
    const before = renders;
    await run(50);
    expect(renders).toBe(before);
    await run(100);
    expect(hook.result.current.text).toBe('5 ');
    await run(500);
    expect(hook.result.current).toMatchObject({ text: '5 € now', status: 'done', stopped: false });
  });

  it('keeps what arrived when stopped, and aborts the request', async () => {
    let signal: AbortSignal | undefined;
    const hook = renderHook(() => useTextStream());
    act(() => void hook.result.current.start((s) => ((signal = s), scriptedStream([{ after: 10, bytes: bytes('Half') }, { after: 1000, bytes: bytes(' more') }], s))));
    await run(20);
    act(() => hook.result.current.stop());
    expect(signal!.aborted).toBe(true);
    await run(2000);
    expect(hook.result.current).toMatchObject({ text: 'Half', status: 'done', stopped: true });
    act(() => hook.result.current.stop());
    act(() => hook.result.current.reset());
    expect(hook.result.current).toMatchObject({ text: '', status: 'idle' });
  });

  it('reports a failure after some text, a bad response and a failed request', async () => {
    const hook = renderHook(() => useTextStream());
    act(() => void hook.result.current.start((s) => scriptedStream([{ after: 10, bytes: bytes('A') }, { after: 10, fail: 'lost' }], s)));
    await run(100);
    expect(hook.result.current).toMatchObject({ text: 'A', status: 'error' });
    expect(hook.result.current.error!.message).toBe('lost');
    await act(() => hook.result.current.start(() => new Response('no', { status: 500 })));
    expect(hook.result.current.error!.message).toContain('500');
    await act(() => hook.result.current.start(() => Promise.reject('offline')));
    expect(hook.result.current.error!.message).toBe('offline');
  });

  it('reads an async iterable, and only the latest request counts', async () => {
    const words = async function* (text: string) {
      yield text;
    };
    const hook = renderHook(() => useTextStream());
    act(() => void hook.result.current.start((s) => scriptedStream([{ after: 100, bytes: bytes('old') }], s)));
    await act(() => hook.result.current.start(() => words('new')));
    await run(500);
    expect(hook.result.current).toMatchObject({ text: 'new', status: 'done' });
    await act(() => hook.result.current.start(() => new Response(null)));
    expect(hook.result.current).toMatchObject({ text: '', status: 'done' });
  });
});

/** jsdom lays nothing out, so the sizes of a scrolling element are set by hand. */
function sized(element: HTMLElement, content: { height: number }) {
  let top = 0;
  Object.defineProperties(element, {
    clientHeight: { get: () => 100, configurable: true },
    scrollHeight: { get: () => content.height, configurable: true },
    scrollTop: { get: () => top, set: (value: number) => (top = Math.max(0, Math.min(value, content.height - 100))), configurable: true },
  });
}

describe('useStickToBottom', () => {
  it('follows new content until the person scrolls up, and again when asked', async () => {
    const content = { height: 300 };
    const element = document.createElement('div');
    document.body.append(element);
    sized(element, content);
    const hook = renderHook(() => useStickToBottom());
    act(() => hook.result.current.ref(element));
    expect(element.scrollTop).toBe(200);
    const grow = async (height: number) => {
      content.height = height;
      await act(async () => void element.append(document.createElement('p')));
      await run(20); // pinned on the next frame
    };
    await grow(400);
    expect(element.scrollTop).toBe(300);

    // Content that grew before the scroll event of our own scrolling arrives must not let go.
    content.height = 450;
    fireEvent.scroll(element);
    await grow(500);
    expect(element.scrollTop).toBe(400);

    element.scrollTop = 100;
    act(() => void fireEvent.scroll(element));
    expect(hook.result.current.atBottom).toBe(false);
    await grow(600);
    expect(element.scrollTop).toBe(100);

    act(() => hook.result.current.scrollToBottom());
    expect(element.scrollTop).toBe(500);
    expect(hook.result.current.atBottom).toBe(true);
    act(() => hook.result.current.ref(null));
    await grow(700);
    expect(element.scrollTop).toBe(500);
    element.remove();
  });
});

describe('StreamingText', () => {
  it('shows the text as text and speaks it by sentence, unless off', async () => {
    const view = render(<StreamingText text="" status="streaming" />);
    view.rerender(<StreamingText text="<b>One.</b> Two. " status="streaming" />);
    await run(200);
    expect(view.container.querySelector('b')).toBeNull();
    expect(said()).toContain('Two.');
    view.unmount();
    const quiet = render(<StreamingText text="" status="streaming" announce="off" />);
    quiet.rerender(<StreamingText text="Three. " status="streaming" announce="off" render={(t) => <em>{t}</em>} />);
    await run(200);
    expect(said()).not.toContain('Three.');
    expect(quiet.container.querySelector('em')!.textContent).toBe('Three. ');
  });
});

const chat = (text: string): Message[] => [
  { id: 's', role: 'system', parts: [{ type: 'text', text: 'Secret rules.' }] },
  { id: 'u', role: 'user', parts: [{ type: 'text', text: 'Email Ana. ' }] },
  {
    id: 'a',
    role: 'assistant',
    parts: [
      { type: 'tool', call: { id: 't1', name: 'send_email', input: { to: 'ana@x.test' }, state: 'awaiting-approval', approvalId: 'p1' } },
      { type: 'text', text },
    ],
  },
];

describe('MessageList', () => {
  it('names each author, leaves system messages out and speaks only the answer being written', async () => {
    const view = render(<MessageList messages={chat('')} status="streaming" />);
    view.rerender(<MessageList messages={chat('Drafted. ')} status="streaming" />);
    await run(200);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(view.container.textContent).not.toContain('Secret');
    expect(said()).toContain('Drafted.');
    expect(said()).not.toContain('Email Ana.');
    expect(view.container.querySelector('[aria-live], [role="log"]')).toBeNull();
    view.rerender(<MessageList messages={chat('Drafted. ')} status="streaming" showSystem />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('speaks the sentence just before a tool call, with no space after it', async () => {
    const answer = (parts: Message['parts']): Message[] => [{ id: 'a', role: 'assistant', parts }];
    const text = { type: 'text', text: 'I will check the file.' } as const;
    const call = { type: 'tool', call: { id: 't', name: 'read', input: {}, state: 'running' } } as const;
    const view = render(<MessageList messages={answer([{ type: 'text', text: '' }])} status="streaming" />);
    view.rerender(<MessageList messages={answer([text])} status="streaming" />);
    view.rerender(<MessageList messages={answer([text, call])} status="streaming" />);
    await run(200);
    expect(said()).toContain('I will check the file.');
    expect(said()).not.toContain('Answer finished');
  });

  it('shows a failure even when no answer had started, and says what it is told after one', async () => {
    const asked: Message[] = [{ id: 'u', role: 'user', parts: [{ type: 'text', text: 'Hi' }] }];
    const view = render(<MessageList messages={asked} status="error" />);
    expect(view.container.querySelector('[data-hl-part="error"][role="alert"]')!.textContent).toBe('The answer failed');
    view.unmount();
    const answer = (text: string): Message[] => [{ id: 'a', role: 'assistant', parts: [{ type: 'text', text }] }];
    const stopped = render(<MessageList messages={answer('')} status="streaming" doneMessage="Answer stopped" />);
    stopped.rerender(<MessageList messages={answer('Half')} status="streaming" doneMessage="Answer stopped" />);
    stopped.rerender(<MessageList messages={answer('Half')} status="done" doneMessage="Answer stopped" />);
    await run(400);
    expect(said()).toContain('Answer stopped');
  });

  it('passes the call to approve and deny', () => {
    const onApprove = vi.fn();
    const onDeny = vi.fn();
    const view = render(<MessageList messages={chat('')} onApprove={onApprove} onDeny={onDeny} describe={() => 'email Ana'} />);
    fireEvent.click(screen.getByRole('button', { name: 'Approve: email Ana' }));
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ approvalId: 'p1' }));
    view.unmount();
    render(<MessageList messages={chat('')} onDeny={onDeny} />);
    fireEvent.click(screen.getByRole('button', { name: /deny/i }));
    expect(onDeny).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }), undefined);
  });

  it('offers a way back after scrolling up', () => {
    render(<MessageList messages={chat('Hi')} renderText={(t) => <strong>{t}</strong>} />);
    const scroller = screen.getByRole('region', { name: 'Conversation' });
    sized(scroller, { height: 400 });
    scroller.scrollTop = 300;
    act(() => void fireEvent.scroll(scroller));
    scroller.scrollTop = 0;
    act(() => void fireEvent.scroll(scroller));
    fireEvent.click(screen.getByRole('button', { name: 'Jump to latest' }));
    expect(scroller.scrollTop).toBe(300);
    expect(document.activeElement).toBe(scroller);
  });

  it('renders on the server and has no axe violations', async () => {
    expect(renderToString(<MessageList messages={chat('Hi')} />)).toContain('Email Ana.');
    vi.useRealTimers();
    const { container } = render(
      <main>
        <MessageList messages={chat('Hi')} onApprove={() => {}} />
      </main>,
    );
    const { violations } = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(violations).toEqual([]);
  });
});

describe('fromAISDK', () => {
  const tool = (state: string, approval?: { id: string; approved?: boolean }) => ({ type: 'tool-send_email', toolCallId: 'c', state, input: { a: 1 }, approval });

  it.each([
    ['input-streaming', undefined, 'input-streaming'],
    ['input-available', undefined, 'running'],
    ['approval-requested', { id: 'p' }, 'awaiting-approval'],
    ['approval-responded', { id: 'p', approved: true }, 'running'],
    ['approval-responded', { id: 'p', approved: false }, 'denied'],
    ['output-available', undefined, 'done'],
    ['output-error', undefined, 'error'],
    ['output-denied', undefined, 'denied'],
  ])('reads the %s state', (state, approval, expected) => {
    const [message] = fromAISDK([{ id: 'm', role: 'assistant', parts: [tool(state, approval)] }]);
    expect(message!.parts[0]).toMatchObject({ type: 'tool', call: { id: 'c', name: 'send_email', state: expected, approvalId: approval?.id } });
  });

  it('keeps text and dynamic tools, and leaves the rest out', () => {
    const parts = [{ type: 'step-start' }, { type: 'reasoning', text: 'hm' }, { type: 'text', text: 'Hi' }, { type: 'dynamic-tool', toolName: 'look', toolCallId: 'd', state: 'output-error', errorText: 'No.' }];
    const [message] = fromAISDK([{ id: 'm', role: 'assistant', parts }]);
    expect(message!.parts).toMatchObject([{ type: 'text', text: 'Hi' }, { type: 'tool', call: { name: 'look', error: 'No.' } }]);
  });

  it('maps the status', () => {
    expect((['submitted', 'streaming', 'ready', 'error'] as const).map(statusFromAISDK)).toEqual(['streaming', 'streaming', 'done', 'error']);
  });
});
