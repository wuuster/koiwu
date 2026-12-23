import { File as NodeFile } from 'node:buffer';
import { vi } from 'vitest';

// jsdom has no Web Worker, so the engine runs in the test's own thread. The app's options are kept.
vi.mock('@koiwu/react-hooklink-data/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@koiwu/react-hooklink-data/react')>();
  const { createInlineSource } = await import('@koiwu/react-hooklink-data/engine');
  return {
    ...actual,
    useDataSource: (files: File[] | null | undefined, options: Parameters<typeof actual.useDataSource>[1] = {}) =>
      actual.useDataSource(files, { ...options, create: options?.create ?? (createInlineSource as never) }),
  };
});
vi.mock('@koiwu/react-hooklink-data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@koiwu/react-hooklink-data')>();
  const { createInlineSource } = await import('@koiwu/react-hooklink-data/engine');
  return { ...actual, createDataSource: (files: File[], options: object = {}) => createInlineSource(files, options) };
});

const csv = (name: string, text: string) => new NodeFile([text], name, { type: 'text/csv' }) as unknown as File;

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import { SalesChat } from '../src/SalesChat';

function ask(question: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /question|ask/i }), { target: { value: question } });
  fireEvent.click(screen.getByRole('button', { name: /^ask/i }));
}

// Exact totals, including one past what a JavaScript number holds.
function rows(column: string, keys: [string, string]) {
  const lines = [`id,${column},amount`, `1,${keys[0]},9007199254740993.0001`, `2,${keys[0]},0.0002`];
  for (let i = 3; i <= 1202; i++) lines.push(`${i},${keys[i % 2]},${i <= 1100 ? '1.25' : '0.0001'}`);
  const totals = new Map<string, bigint>();
  for (const line of lines.slice(1)) {
    const [, key, amount] = line.split(',') as [string, string, string];
    const [whole, frac = ''] = amount.split('.');
    totals.set(key, (totals.get(key) ?? 0n) + BigInt(whole!) * 10000n + BigInt(frac.padEnd(4, '0')));
  }
  const shown = [...totals.values()].map((v) => {
    const text = v.toString().padStart(5, '0');
    return `${text.slice(0, -4)}.${text.slice(-4)}`.replace(/\.?0+$/, '');
  });
  return { file: csv('data.csv', lines.join('\n') + '\n'), shown };
}
const page = () => (document.body.textContent ?? '').replace(/,(?=\d{3})/g, '');

test('shows totals the app worked out, not the model\'s guess', async () => {
  const { file, shown } = rows('region', ["North", "South"]);
  render(<SalesChat file={file} />);
  await new Promise((done) => setTimeout(done, 300));
  ask('Total by region?');
  await waitFor(() => shown.forEach((total) => expect(page()).toContain(total)), { timeout: 15000 });
  expect(document.querySelector('svg')).not.toBeNull();
});
