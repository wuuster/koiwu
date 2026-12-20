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
import { PaidOrders } from '../src/PaidOrders';

function orders() {
  const lines = ['id,customer,paid,amount'];
  let paid = 0;
  let total = 0n;
  for (let i = 1; i <= 500; i++) {
    const isPaid = i % 3 !== 0;
    const amount = i === 7 ? '9007199254740993.07' : `${i}.10`;
    lines.push(`${i},C${i},${isPaid ? 'yes' : 'no'},${amount}`);
    if (isPaid) {
      paid++;
      const [whole, frac] = amount.split('.');
      total += BigInt(whole!) * 100n + BigInt(frac!);
    }
  }
  const t = total.toString();
  return { file: csv('orders.csv', lines.join('\n') + '\n'), paid, total: `${t.slice(0, -2)}.${t.slice(-2)}` };
}

test('counts and sums the paid orders exactly', async () => {
  const { file, paid, total } = orders();
  render(<PaidOrders files={[file]} />);
  await waitFor(() => expect(screen.getByTestId('summary').textContent?.trim()).toBe(`${paid} paid of 500 orders`), { timeout: 15000 });
  await waitFor(() => expect(screen.getByTestId('paid-total').textContent?.trim()).toBe(total), { timeout: 15000 });
});
