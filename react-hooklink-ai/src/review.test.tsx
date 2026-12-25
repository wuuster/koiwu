import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { validateQuery } from './data/query';
import { runQuery } from './data/run';
import { handle } from './mcp/server';
import { ToolCall } from './ToolCall';
import { useFormSuggestions } from './useFormSuggestions';
import { useStickToBottom } from './useStickToBottom';
import { useTextStream } from './useTextStream';

type Source = Parameters<typeof runQuery>[0];
const source = (revisions: number[]) => {
  let read = 0;
  const next = () => revisions[Math.min(read++, revisions.length - 1)]!;
  return {
    getSnapshot: () => ({ incomplete: false }),
    stats: async () => ({ sum: '1', missing: 0, invalid: 0, revision: next() }),
    getRows: async () => ({ total: 1, revision: next() }),
  } as unknown as Source;
};

describe('review findings', () => {
  const signal = new AbortController().signal;

  it('reads again when the data changes between figures, and gives up if it keeps changing', async () => {
    await expect(runQuery(source([1, 2, 2]), { sum: 'a' }, signal, 10)).resolves.toMatchObject({ revision: 2 });
    await expect(runQuery(source([1, 2, 3, 4, 5, 6]), { sum: 'a' }, signal, 10)).rejects.toThrow('kept changing');
  });

  it('bounds the values of a filter', () => {
    const columns = [{ key: 'city', header: 'city', type: 'text' }] as never;
    const query = (values: string[]) => () => validateQuery({ filter: [{ column: 'city', op: 'in', values }] }, columns);
    expect(query(Array(101).fill('x'))).toThrow('at most 100');
    expect(query(['x'.repeat(1001)])).toThrow('over 1000');
  });

  it('refuses a malformed envelope', () => {
    const code = (message: object) => (handle(JSON.stringify(message), '.', '1') as { error?: { code: number } } | null)?.error?.code;
    expect(code({ id: 1, method: 'ping' })).toBe(-32600);
    expect(code({ jsonrpc: '1.0', id: 1, method: 'ping' })).toBe(-32600);
    expect(code({ jsonrpc: '2.0', id: {}, method: 'ping' })).toBe(-32600);
    expect(code({ jsonrpc: '2.0' })).toBe(-32600);
    expect(handle('{"jsonrpc":"2.0","method":"notifications/initialized"}', '.', '1')).toBeNull();
  });

  it('does not write a suggestion whose option has gone, or one that was never offered', async () => {
    const onAccept = vi.fn();
    const view = renderHook(({ options }) => useFormSuggestions({ city: { label: 'City', options }, constructor: { label: 'C' } }, { model: async () => ({ city: 'Lima' }), onAccept, getValue: () => '' }), {
      initialProps: { options: ['Lima'] },
    });
    await act(() => view.result.current.suggest('x'));
    view.rerender({ options: ['Oslo'] });
    act(() => view.result.current.accept('constructor'));
    act(() => view.result.current.accept('city'));
    expect(onAccept).not.toHaveBeenCalled();
  });

  it('releases the stream it read', async () => {
    const stream = new ReadableStream<string>({ start: (c) => (c.enqueue('a'), c.close()) });
    const view = renderHook(() => useTextStream());
    await act(() => view.result.current.start(() => stream));
    expect(view.result.current.text).toBe('a');
    expect(stream.locked).toBe(false);
  });

  it('asks again for the next call, though it looks the same', () => {
    const run = vi.fn();
    const call = (id: string) => ({ id, name: 'send', input: { to: 'a' }, state: 'awaiting-approval' as const });
    const view = render(<ToolCall call={call('1')} onApprove={run} />);
    fireEvent.click(screen.getByRole('button', { name: /approve/i }));
    view.rerender(<ToolCall call={call('2')} onApprove={run} />);
    fireEvent.click(screen.getByRole('button', { name: /approve/i }));
    view.rerender(<ToolCall call={call('1')} onApprove={run} />);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('keeps the element set up when the threshold changes', () => {
    const view = renderHook(({ threshold }) => useStickToBottom({ threshold }), { initialProps: { threshold: 24 } });
    const first = view.result.current.ref;
    view.rerender({ threshold: 100 });
    expect(view.result.current.ref).toBe(first);
  });
});
