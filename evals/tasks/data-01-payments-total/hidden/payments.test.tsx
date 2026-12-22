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

import { render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import { PaymentsTotal } from '../src/PaymentsTotal';

function payments() {
  const lines = ['id,payer,amount'];
  let total = 0n;
  // The first 1,100 rows have two places; later rows have four.
  for (let i = 1; i <= 1300; i++) {
    const amount = i <= 1100 ? `${i}.25` : i === 1300 ? '9007199254740993.0001' : `${i}.1234`;
    lines.push(`${i},P${i},${amount}`);
    const [whole, frac = ''] = amount.split('.');
    total += BigInt(whole!) * 10000n + BigInt(frac.padEnd(4, '0'));
  }
  const text = total.toString().padStart(5, '0');
  return { file: csv('payments.csv', lines.join('\n') + '\n'), expected: `${text.slice(0, -4)}.${text.slice(-4)}` };
}

test('shows the exact total, with every row counted', async () => {
  const { file, expected } = payments();
  render(<PaymentsTotal files={[file]} />);
  await waitFor(() => expect(screen.getByTestId('total').textContent?.trim()).toBe(expected), { timeout: 15000 });
  expect(await screen.findByRole('table', { name: 'Payments' }, { timeout: 15000 })).toBeTruthy();
});
