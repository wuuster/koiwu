import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToolCall, type ToolCallData } from './ToolCall';

const call = (id: string, state: ToolCallData['state'] = 'awaiting-approval'): ToolCallData => ({ id, name: 'delete_file', input: { path: '/a' }, state });
const approve = () => screen.queryByRole('button', { name: /Approve/ });

describe('ToolCall approvals', () => {
  it('ignores the second click of a double click, which can land on the next call', () => {
    const run = vi.fn();
    const view = render(<ToolCall call={call('a')} onApprove={run} />);
    fireEvent.click(approve()!, { detail: 1 });
    view.rerender(<ToolCall call={call('b')} onApprove={run} />);
    fireEvent.click(approve()!, { detail: 2 });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('does not ask again for a call already answered, after another was shown', () => {
    const run = vi.fn();
    const view = render(<ToolCall call={call('a')} onApprove={run} />);
    fireEvent.click(approve()!);
    view.rerender(<ToolCall call={call('b')} onApprove={run} />);
    view.rerender(<ToolCall call={call('a')} onApprove={run} />);
    expect(approve()).toBeNull();
    // Once that call itself has moved on, a new request for it can be answered.
    view.rerender(<ToolCall call={call('a', 'done')} onApprove={run} />);
    view.rerender(<ToolCall call={call('a')} onApprove={run} />);
    expect(approve()).not.toBeNull();
  });
});
