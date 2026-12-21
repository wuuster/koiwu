import type { ColumnSpec, ColumnType } from '@koiwu/react-hooklink-data';

/** How many rows each sample has. The large one is about 45 MB and is built in your browser, never downloaded. */
export const sampleSizes = [
  { value: 'small', label: '5,000 rows', rows: 5_000 },
  { value: 'medium', label: '100,000 rows', rows: 100_000 },
  { value: 'large', label: '500,000 rows', rows: 500_000 },
] as const;
export type SampleSize = (typeof sampleSizes)[number]['value'];
export type SampleFormat = 'csv' | 'ndjson' | 'json';

export const cities = ['Austin', 'Berlin', 'Cairo', 'Delhi', 'Lagos', 'Lima', 'Lisbon', 'Osaka', 'Paris', 'Seoul', 'Sydney', 'Toronto'];
export const categories = ['Books', 'Games', 'Garden', 'Home', 'Music', 'Outdoors', 'Toys', 'Wellness'];
const channels = ['Web', 'Store', 'App'];
const statuses = ['Paid', 'Paid', 'Paid', 'Shipped', 'Shipped', 'Pending', 'Returned'];

/** Column types for the orders file. The engine only suggests types, so a page that knows them says so. */
export const orderColumns: Record<string, ColumnSpec | ColumnType> = {
  id: 'integer',
  date: 'date',
  quantity: 'integer',
  unit_price: { type: 'decimal', scale: 2 },
  discount: 'number',
  amount: 'number',
  rating: 'integer',
  express: 'boolean',
};

/** The same small generator every time: a given size is the same file for everyone, so numbers in the docs match. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY = 86_400_000;
const START = Date.UTC(2025, 0, 1);
const DAYS = 718; // the two years up to the 19th of December 2026
const pick = <T>(rand: () => number, list: readonly T[]) => list[Math.floor(rand() * list.length)]!;

/** A busier year, a December peak, and a few categories that sell more than others, so charts have a shape. */
function order(i: number, rand: () => number) {
  const day = Math.floor(rand() * DAYS);
  const month = new Date(START + day * DAY).getUTCMonth();
  const season = 1 + 0.35 * Math.sin(((month - 2) / 12) * Math.PI * 2) + (month === 11 ? 0.35 : 0);
  const category = pick(rand, categories);
  const quantity = 1 + Math.floor(rand() ** 2 * 11);
  const cents = Math.round((4 + rand() ** 1.6 * 96 + categories.indexOf(category) * 3) * 100);
  const discount = rand() < 0.35 ? Math.round(rand() * 30) / 100 : 0;
  const amount = Math.round((quantity * (cents / 100) * (1 - discount) * (0.85 + (day / DAYS) * 0.4) * season) * 100) / 100;
  const status = pick(rand, statuses);
  return {
    id: i + 1,
    date: new Date(START + day * DAY).toISOString().slice(0, 10),
    city: pick(rand, cities),
    category,
    channel: pick(rand, channels),
    customer: `Customer ${1 + Math.floor(rand() * 9000)}`,
    status,
    quantity,
    unit_price: (cents / 100).toFixed(2),
    discount,
    amount,
    rating: status === 'Returned' || rand() < 0.2 ? '' : 1 + Math.floor(rand() * 5),
    express: rand() < 0.18,
  };
}

const headers = ['id', 'date', 'city', 'category', 'channel', 'customer', 'status', 'quantity', 'unit_price', 'discount', 'amount', 'rating', 'express'] as const;
const csvLine = (row: ReturnType<typeof order>) => headers.map((key) => row[key]).join(',') + '\n';
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Builds the orders file in pieces, so the page stays alive while a big one is made. */
export async function makeOrders(rows: number, format: SampleFormat, signal?: AbortSignal): Promise<File> {
  const rand = random(7);
  const parts: string[] = [];
  const chunk = 20_000;

  if (format === 'json') parts.push('[');
  else if (format === 'csv') parts.push(headers.join(',') + '\n');

  for (let start = 0; start < rows; start += chunk) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    let text = '';
    for (let i = start; i < Math.min(rows, start + chunk); i++) {
      const row = order(i, rand);
      if (format === 'csv') text += csvLine(row);
      else if (format === 'ndjson') text += JSON.stringify(row) + '\n';
      else text += (i ? ',' : '') + JSON.stringify(row);
    }
    parts.push(text);
    await tick();
  }

  if (format === 'json') parts.push(']');
  const type = format === 'csv' ? 'text/csv' : format === 'json' ? 'application/json' : 'application/x-ndjson';
  return new File(parts, `orders.${format}`, { type });
}

export const stockColumns: Record<string, ColumnSpec | ColumnType> = {
  time: 'date',
  open: 'number',
  high: 'number',
  low: 'number',
  close: 'number',
  volume: 'integer',
};

/** Half-hour prices for two years of weekdays, for the candlestick chart: a walk with a pull upward and a few shocks. */
export function makeStocks(): File {
  const rand = random(11);
  let price = 100;
  const lines = ['time,open,high,low,close,volume\n'];
  for (let day = 0; day < DAYS; day++) {
    const date = new Date(START + day * DAY);
    const weekday = date.getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const shock = rand() < 0.03 ? (rand() - 0.5) * 8 : 0;
    for (let bar = 0; bar < 13; bar++) {
      const minutes = 14 * 60 + 30 + bar * 30;
      const open = price;
      const close = Math.max(5, open + (rand() - 0.485) * 1.1 + (bar === 0 ? shock : 0));
      const high = Math.max(open, close) + rand() * 0.6;
      const low = Math.min(open, close) - rand() * 0.6;
      const time = `${date.toISOString().slice(0, 10)}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00Z`;
      lines.push(`${time},${open.toFixed(2)},${high.toFixed(2)},${low.toFixed(2)},${close.toFixed(2)},${Math.floor(20_000 + rand() * 90_000 * (1 + Math.abs(close - open)))}\n`);
      price = close;
    }
  }
  return new File(lines, 'prices.csv', { type: 'text/csv' });
}
