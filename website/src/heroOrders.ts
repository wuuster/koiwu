import type { ColumnSpec, ColumnType } from '@koiwu/react-hooklink-data';

// The kitchen's orders behind the home page banner's Data and UI slides. The docs' other demos keep their own
// sample (showcase/sample.ts). Everything here is made up.

export const ROWS = 5_000;

/** The order that slides 2 to 5 follow. It is the newest row of the file. */
export const MAYA = { id: ROWS, customer: 'Maya', dish: 'Miso bowl', quantity: 2 } as const;

export const orderColumns: Record<string, ColumnSpec | ColumnType> = {
  id: 'integer',
  date: 'date',
  quantity: 'integer',
  unit_price: { type: 'decimal', scale: 2 },
  amount: { type: 'decimal', scale: 2 },
};

/** Prices in cents, so the totals are exact. A dish listed twice sells twice as often. */
const cents = { 'Miso bowl': 1550, 'Green curry': 1650, 'Lemon pasta': 1450, 'Falafel wrap': 1200, 'Tomato soup': 950 };
type Dish = keyof typeof cents;
const menu: Dish[] = ['Miso bowl', 'Miso bowl', 'Miso bowl', 'Miso bowl', 'Green curry', 'Green curry', 'Green curry', 'Lemon pasta', 'Lemon pasta', 'Falafel wrap', 'Tomato soup'];
const customers = ['Ana', 'Ben', 'Chloe', 'Dev', 'Elif', 'Femi', 'Grace', 'Hugo', 'Ines', 'Jun'];
const channels = ['Web', 'App', 'Phone'];

/** The rows the table opens on, oldest first. */
const newest: Array<{ customer: string; dish: Dish; quantity: number; status: string }> = [
  { customer: 'Hugo', dish: 'Miso bowl', quantity: 1, status: 'Delivered' },
  { customer: 'Ines', dish: 'Lemon pasta', quantity: 3, status: 'Delivered' },
  { customer: 'Dev', dish: 'Green curry', quantity: 1, status: 'Cooking' },
  { customer: MAYA.customer, dish: MAYA.dish, quantity: MAYA.quantity, status: 'On its way' },
];

const START = Date.UTC(2026, 8, 1);
const DAY = 86_400_000;
const PER_DAY = 50;

/** The same file every time: the choices come from a small seeded generator. */
export function makeOrders(): File {
  let seed = 7;
  const next = (below: number) => {
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
    return Math.floor((seed / 4_294_967_296) * below);
  };
  const lines = ['id,date,customer,dish,quantity,unit_price,status,amount,channel\n'];
  for (let id = 1; id <= ROWS; id++) {
    const row = newest[id - 1 - (ROWS - newest.length)] ?? {
      customer: customers[next(customers.length)]!,
      dish: menu[next(menu.length)]!,
      quantity: 1 + next(3),
      status: 'Delivered',
    };
    const date = new Date(START + Math.floor((id - 1) / PER_DAY) * DAY).toISOString().slice(0, 10);
    const price = cents[row.dish];
    lines.push(`${[id, date, row.customer, row.dish, row.quantity, (price / 100).toFixed(2), row.status, ((price * row.quantity) / 100).toFixed(2), channels[next(channels.length)]].join(',')}\n`);
  }
  return new File(lines, 'orders.csv', { type: 'text/csv' });
}
