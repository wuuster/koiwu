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
import { RevenueByCity } from '../src/RevenueByCity';

function orders() {
  const lines = ['id,city,amount'];
  const cities = ['Osaka', 'Lima', 'Oslo'];
  for (let i = 1; i <= 300; i++) lines.push(`${i},${cities[i % 3]},${i % 3 === 0 ? '10.00' : i % 3 === 1 ? '2.50' : '1.25'}`);
  return csv('orders.csv', lines.join('\n') + '\n');
}

test('draws one bar per city with the summed amount', async () => {
  const { container } = render(<RevenueByCity files={[orders()]} />);
  await waitFor(() => expect(container.textContent).toContain('Oslo'), { timeout: 15000 });
  expect(container.querySelector('svg')).not.toBeNull();
  expect(screen.getAllByText(/Revenue by city/).length).toBeGreaterThan(0);
  // The numbers are read from the chart's own table view.
  const toggle = screen.queryAllByText(/View .*as table/)[0];
  if (toggle) fireEvent.click(toggle);
  const sums = () => {
    const out: Record<string, number[]> = {};
    for (const row of container.querySelectorAll('tr')) {
      const cells = [...row.querySelectorAll('td, th')].map((cell) => (cell.textContent ?? '').replace(/[,$\s]/g, ''));
      if (cells[0]) out[cells[0]] = cells.slice(1).map(Number);
    }
    return out;
  };
  await waitFor(
    () => {
      const found = sums();
      expect(found.Osaka).toContain(1000);
      expect(found.Lima).toContain(250);
      expect(found.Oslo).toContain(125);
    },
    { timeout: 15000 },
  );
});
