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

import { render, screen, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { LargestPayments } from '../src/LargestPayments';

function payments() {
  const lines = ['id,payer,amount'];
  // Amounts that sort wrongly as text: 999.99 < 1000.00 < 9000.00 < 12000.50 < 100000.00.
  for (let i = 1; i <= 60; i++) lines.push(`${i},P${i},${(i * 977.13).toFixed(2)}`);
  lines.push('61,Smallest,999.99', '62,Biggest,100000.00', '63,Exact,1000.00');
  return csv('payments.csv', lines.join('\n') + '\n');
}

const bodyRows = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .filter((row) => within(row).queryAllByRole('columnheader').length === 0);

test('shows payments of at least 1000, largest first, 20 per page', async () => {
  render(<LargestPayments files={[payments()]} />);
  const table = await screen.findByRole('table', { name: 'Largest payments' }, { timeout: 15000 });
  await waitFor(() => expect(bodyRows(table)[0]?.textContent).toContain('Biggest'), { timeout: 15000 });
  const rows = bodyRows(table);
  expect(rows).toHaveLength(20);
  const amounts = rows.map((row) => {
    const cells = [...row.querySelectorAll('td, th, [role="cell"], [role="gridcell"]')].map((cell) => (cell.textContent ?? '').trim().replace(/[,$\s]/g, ''));
    return Number(cells.filter((text) => /^\d+\.\d{2}$/.test(text)).at(-1));
  });
  expect(amounts.every((a) => a >= 1000)).toBe(true);
  expect([...amounts].sort((a, b) => b - a)).toEqual(amounts);
  expect(screen.queryByText('Smallest')).toBeNull();
});
