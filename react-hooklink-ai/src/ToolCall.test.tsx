import { act, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { StrictMode, useState } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToolCall, type ToolCallData, type ToolCallState } from './ToolCall';

const email = (state: ToolCallState, extra?: Partial<ToolCallData>): ToolCallData => ({
  name: 'send_email',
  input: { to: ['a@x.test', 'b@x.test', 'c@x.test'], subject: '<img src=x onerror=alert(1)>' },
  state,
  ...extra,
});
const describeCall = () => 'send email to 3 people';
const said = () => [...document.querySelectorAll('[role="status"]')].map((el) => el.textContent).join('');
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 150)));

afterEach(() => vi.useRealTimers());

describe('ToolCall', () => {
  it('shows the real inputs, as text, and names the buttons after the action', () => {
    const { container } = render(<ToolCall call={email('awaiting-approval')} describe={describeCall} onApprove={() => {}} onDeny={() => {}} />);
    expect(screen.getByRole('button', { name: 'Approve: send email to 3 people' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Deny: send email to 3 people' })).toBeDefined();
    expect(container.textContent).toContain('c@x.test');
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(container.querySelector('img')).toBeNull();
  });

  it('approves only on a click, once, and never by submitting a form', async () => {
    const onApprove = vi.fn();
    const submit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={submit}>
        <ToolCall call={email('awaiting-approval')} onApprove={onApprove} />
      </form>,
    );
    expect(document.activeElement).toBe(document.body);
    const approve = screen.getByRole('button', { name: /approve/i });
    expect(approve.getAttribute('type')).toBe('button');
    fireEvent.click(approve);
    fireEvent.click(approve);
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(submit).not.toHaveBeenCalled();
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('group'));
  });

  it('asks again when the inputs change after an answer', () => {
    const onApprove = vi.fn();
    const view = render(<ToolCall call={email('awaiting-approval')} onApprove={onApprove} />);
    fireEvent.click(screen.getByRole('button', { name: /approve/i }));
    view.rerender(<ToolCall call={email('awaiting-approval', { input: { to: ['z@x.test'] } })} onApprove={onApprove} />);
    fireEvent.click(screen.getByRole('button', { name: /approve/i }));
    expect(onApprove).toHaveBeenCalledTimes(2);
  });

  it('denies', () => {
    const onDeny = vi.fn();
    render(<ToolCall call={email('awaiting-approval')} onDeny={onDeny} />);
    fireEvent.click(screen.getByRole('button', { name: /deny/i }));
    expect(onDeny).toHaveBeenCalledTimes(1);
  });

  it('announces each change of state once', async () => {
    function Flow() {
      const [state, setState] = useState<ToolCallState>('input-streaming');
      return (
        <>
          <button type="button" onClick={() => setState(state === 'input-streaming' ? 'awaiting-approval' : state === 'awaiting-approval' ? 'running' : 'done')}>
            next
          </button>
          <ToolCall call={email(state)} describe={describeCall} />
        </>
      );
    }
    render(
      <StrictMode>
        <Flow />
      </StrictMode>,
    );
    const heard: string[] = [];
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'next' }));
      await settle();
      heard.push(said());
    }
    expect(heard[0]).toBe('send email to 3 people: Waiting for your approval');
    expect(heard[1]).toContain('send email to 3 people: Running');
    expect(heard[2]).toContain('send email to 3 people: Done');
    expect(heard[2]!.match(/: Done/g)).toHaveLength(1);
  });

  it('does not announce history, and shows an error as an alert', async () => {
    const view = render(<ToolCall call={email('done')} />);
    await settle();
    expect(said()).toBe('');
    view.rerender(<ToolCall call={email('error', { error: 'The server refused it.' })} />);
    expect(view.container.querySelector('[role="alert"]')!.textContent).toBe('The server refused it.');
  });

  it('shows inputs that are not an object, and ones that cannot be written', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    const view = render(<ToolCall call={{ name: 'a', input: 'just text', state: 'done' }} />);
    expect(view.container.textContent).toContain('just text');
    view.rerender(<ToolCall call={{ name: 'a', input: { loop, big: 10n }, state: 'done' }} />);
    expect(view.container.textContent).toContain('[cannot be shown]');
    expect(view.container.textContent).toContain('10');
  });

  it('renders on the server from the state given', () => {
    const html = renderToString(<ToolCall call={email('awaiting-approval')} onApprove={() => {}} />);
    expect(html).toContain('Waiting for your approval');
    expect(html).toContain('data-hl-state="awaiting-approval"');
  });

  it('has no axe violations', async () => {
    const { container } = render(
      <main>
        <ToolCall call={email('awaiting-approval')} onApprove={() => {}} onDeny={() => {}} />
        <ToolCall call={email('error', { error: 'No.' })} />
      </main>,
    );
    const { violations } = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(violations).toEqual([]);
  });

  it('takes focus off a button when another call replaces the one it was for', () => {
    const first = vi.fn();
    const second = vi.fn();
    const view = render(<ToolCall call={email('awaiting-approval', { id: 'a' })} onApprove={first} onDeny={() => {}} />);
    const button = screen.getByRole('button', { name: /^Approve/ });
    button.focus();
    // The same call drawn again leaves focus where it is.
    view.rerender(<ToolCall call={email('awaiting-approval', { id: 'a' })} onApprove={first} onDeny={() => {}} />);
    expect(document.activeElement).toBe(button);
    view.rerender(<ToolCall call={email('awaiting-approval', { id: 'b' })} onApprove={second} onDeny={() => {}} />);
    expect(document.activeElement).toBe(screen.getByRole('group'));
    expect(second).not.toHaveBeenCalled();
  });

  it('gives another call buttons of its own', () => {
    const view = render(<ToolCall call={email('awaiting-approval', { id: 'a' })} onApprove={() => {}} />);
    const button = screen.getByRole('button', { name: /^Approve/ });
    view.rerender(<ToolCall call={email('awaiting-approval', { id: 'b' })} onApprove={() => {}} />);
    expect(button.isConnected).toBe(false);
  });

  it('leaves focus elsewhere alone when the call changes', () => {
    const view = render(
      <>
        <input aria-label="Message" />
        <ToolCall call={email('awaiting-approval', { id: 'a' })} onApprove={() => {}} />
      </>,
    );
    screen.getByRole('textbox').focus();
    view.rerender(
      <>
        <input aria-label="Message" />
        <ToolCall call={email('awaiting-approval', { id: 'b' })} onApprove={() => {}} />
      </>,
    );
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
  });

  it('announces a new call that waits in the same place', async () => {
    const view = render(<ToolCall call={email('awaiting-approval', { id: 'a' })} describe={() => 'send the first'} />);
    await settle();
    // StrictMode is on for these tests.
    expect(said()).toBe('send the first: Waiting for your approval');
    view.rerender(<ToolCall call={email('awaiting-approval', { id: 'b' })} describe={() => 'send the second'} />);
    await settle();
    expect(said()).toContain('send the second: Waiting for your approval');
  });
});
