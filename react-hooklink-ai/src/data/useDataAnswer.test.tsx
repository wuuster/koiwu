import { act, renderHook, waitFor } from '@testing-library/react';
import { File as NodeFile } from 'node:buffer';
import { createInlineSource } from '@koiwu/react-hooklink-data/engine';
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { describeColumnsForModel, queryTool, validateQuery } from './query';
import { useDataAnswer, type DataAnswerRequest } from './useDataAnswer';

const CSV = ['id,city,amount,paid,when', '1,Oslo,9007199254740993.0001,true,2026-03-01', '2,Oslo,0.0002,false,2026-03-02', '3,Lima,1.25,true,2026-04-01', '4,Lima,,true,2026-04-02'].join('\n');

async function open(text = CSV) {
  // jsdom's File cannot be streamed, which the engine needs.
  const file = new NodeFile([text], 'payments.csv', { type: 'text/csv' }) as unknown as File;
  const source = createInlineSource([file], { columns: { amount: { type: 'decimal', scale: 4 }, paid: 'boolean' } });
  await waitFor(() => expect(source.getSnapshot().status).toBe('ready'));
  return source;
}

async function answerTo(input: unknown, csv?: string) {
  const source = await open(csv);
  const hook = renderHook(() => useDataAnswer(source, { model: async () => input }));
  await act(() => hook.result.current.ask('?'));
  return hook.result.current;
}

describe('useDataAnswer', () => {
  it('gives the engine’s exact totals by group', async () => {
    const result = await answerTo({ sum: 'amount', groupBy: 'city' });
    expect(result.status).toBe('done');
    expect(result.query).toEqual({ sum: 'amount', groupBy: 'city' });
    expect(Object.fromEntries(result.answer!.rows.map((r) => [r.key, r.sum]))).toEqual({ Oslo: '9007199254740993.0003', Lima: '1.2500' });
    expect(result.answer!.missing).toBe(1);
  });

  it('counts and summarises the rows a filter matches', async () => {
    const result = await answerTo({ filter: [{ column: 'city', op: 'equals', value: 'Lima' }], max: 'amount' });
    expect(result.answer!.rows).toMatchObject([{ count: 2, max: expect.stringMatching(/^1\.25(00)?$/) }]);
    expect((await answerTo({})).answer!.rows).toEqual([{ count: 4 }]);
    expect((await answerTo({ filter: [{ column: 'amount', op: 'between', value: 1, value2: '2' }] })).answer!.rows).toEqual([{ count: 1 }]);
    const last = await answerTo({ filter: [{ column: 'city', op: 'in', values: ['Oslo'] }, { column: 'paid', op: 'isTrue' }] });
    expect(last.answer!.rows).toEqual([{ count: 1 }]);
  });

  it('offers a tool built from the columns, and no rows', async () => {
    const source = await open();
    const model = vi.fn<(request: DataAnswerRequest) => Promise<object>>(async () => ({}));
    const hook = renderHook(() => useDataAnswer({ source }, { model }), { wrapper: StrictMode });
    expect(model).not.toHaveBeenCalled();
    await act(() => hook.result.current.ask('how many?'));
    expect(model).toHaveBeenCalledTimes(1);
    const { tool, question } = model.mock.calls[0]![0];
    expect(question).toBe('how many?');
    expect(tool.name).toBe('query_data');
    expect(tool.description).toContain('amount: decimal with 4 places');
    expect(JSON.stringify(tool)).not.toContain('Lima');
  });

  it.each([
    ['nothing', null, 'did not ask'],
    ['text', 'SELECT *', 'not an object'],
    ['an unknown key', { delete: true }, '"delete"'],
    ['an unknown column', { sum: 'salary' }, 'no column "salary"'],
    ['a sum of text', { sum: 'city' }, 'needs a number column'],
    ['two groups', { groupBy: ['city', 'paid'] }, 'more than one'],
    ['a filter that is not a list', { filter: {} }, 'list'],
    ['a filter that is not an object', { filter: ['x'] }, 'not an object'],
    ['an unknown filter key', { filter: [{ column: 'city', op: 'equals', value: 'a', regex: 1 }] }, '"regex"'],
    ['an operator for another type', { filter: [{ column: 'city', op: 'gt', value: '1' }] }, 'does not apply'],
    ['in without values', { filter: [{ column: 'city', op: 'in' }] }, 'needs values'],
    ['an inexact number', { filter: [{ column: 'amount', op: 'gt', value: 2 ** 60 }] }, 'must be text'],
  ])('refuses %s', async (_what, input, why) => {
    const result = await answerTo(input);
    expect(result.status).toBe('error');
    expect(result.answer).toBeNull();
    expect(result.error!.message).toContain(why);
  });

  it('every query it accepts is valid; every other is refused', async () => {
    const source = await open();
    const { columns } = source.getSnapshot();
    const tool = queryTool(columns);
    const pool = ['city', 'amount', 'paid', 'when', 'nope', '', 7, null, undefined, ['city'], { column: 'city' }];
    const ops = ['equals', 'gt', 'between', 'isTrue', 'in', 'isMissing', 'drop'];
    let seed = 42;
    const pick = <T,>(list: T[]) => list[(seed = (seed * 48271) % 2147483647) % list.length]!;
    for (let i = 0; i < 2000; i++) {
      const input = {
        [pick(['sum', 'mean', 'min', 'max', 'groupBy', 'other'])]: pick(pool),
        ...(i % 2 ? { filter: [{ column: pick(pool), op: pick(ops), value: pick(['1', 'a', 5, null]), values: pick([['a'], [], 'a']) }] } : {}),
      };
      let query;
      try {
        query = validateQuery(input, columns);
      } catch (error) {
        expect((error as Error).name).toBe('DataQueryError');
        continue;
      }
      // What is accepted only names real columns, and checking it again changes nothing.
      expect(validateQuery(query, columns)).toEqual(query);
      for (const name of [query.sum, query.mean, query.groupBy, ...(query.filter ?? []).map((f) => f.column)]) {
        if (name !== undefined) expect(columns.map((c) => c.key)).toContain(name);
      }
      for (const key of Object.keys(query)) expect(Object.keys((tool.inputSchema as { properties: object }).properties)).toContain(key);
    }
  });

  it('sums match a decimal reference', async () => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const totals = new Map<string, bigint>();
    const lines = ['id,city,amount'];
    for (let i = 0; i < 3000; i++) {
      const city = ['a', 'b', 'c'][next(3)]!;
      const units = BigInt(next(1_000_000_000)) * BigInt(next(1_000_000)) - 10n ** 14n;
      const abs = (units < 0n ? -units : units).toString().padStart(5, '0');
      lines.push(`${i},${city},${units < 0n ? '-' : ''}${abs.slice(0, -4)}.${abs.slice(-4)}`);
      totals.set(city, (totals.get(city) ?? 0n) + units);
    }
    const result = await answerTo({ groupBy: 'city', sum: 'amount' }, lines.join('\n'));
    for (const row of result.answer!.rows) expect(BigInt(row.sum!.replace('.', ''))).toBe(totals.get(row.key!));
    expect(result.answer!.rows).toHaveLength(3);
  });

  it('keeps only the latest question, and reset clears it', async () => {
    const source = await open();
    const waiting: Array<{ signal: AbortSignal; give: (value: unknown) => void }> = [];
    const model = ({ signal }: DataAnswerRequest) => new Promise((give) => waiting.push({ signal, give }));
    const hook = renderHook(() => useDataAnswer(source, { model }));
    act(() => void hook.result.current.ask('one'));
    act(() => void hook.result.current.ask('two'));
    expect(waiting[0]!.signal.aborted).toBe(true);
    await act(async () => waiting[1]!.give({}));
    await act(async () => waiting[0]!.give({ sum: 'city' }));
    await waitFor(() => expect(hook.result.current.status).toBe('done'));
    act(() => hook.result.current.reset());
    expect(hook.result.current).toMatchObject({ status: 'idle', answer: null, query: null });
  });

  it('fails when the data is not open or the model fails', async () => {
    const hook = renderHook(() => useDataAnswer(null, { model: async () => ({}) }));
    await act(() => hook.result.current.ask('?'));
    expect(hook.result.current.error!.message).toContain('not open');
    const source = await open();
    const failing = renderHook(() => useDataAnswer(source, { model: async () => Promise.reject('offline') }));
    await act(() => failing.result.current.ask('?'));
    expect(failing.result.current.error!.message).toBe('offline');
  });

  it('renders on the server without asking anything', () => {
    const model = vi.fn();
    function Page() {
      return <p>{useDataAnswer(null, { model }).status}</p>;
    }
    expect(renderToString(<Page />)).toContain('idle');
    expect(model).not.toHaveBeenCalled();
  });

  it('describes columns for a model', async () => {
    const source = await open();
    expect(describeColumnsForModel(source.getSnapshot().columns)).toContain('- city: text; filter with contains');
  });
});
