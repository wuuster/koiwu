// The test rows. Every value is worked out from the row number, so a test knows the right answer without reading it back
// from the engine. Used in the page (to make small files) and in Node (to write big ones to disk).
const CITIES = ['Boston', 'Lagos', 'Budapest', 'San José', 'Kraków', 'Osaka'];
// Most of these are not ASCII, and with a number after each they are almost all different: the text path that is fast for
// ASCII has to cope with the rest, and a sort has little repetition to take advantage of.
const SURNAMES = ['Kraków', 'Łukasz', 'Müller', 'Ñandú', 'Zoë', 'Åberg', 'Ōtsuka', 'Smith', 'Nguyen', 'García', 'Dvořák', 'Brown'];

/** A mixing hash, so values look random rather than following a pattern that a sort could take advantage of. */
export function mix(id: number): number {
  let x = (id + 0x9e3779b9) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

export const HEADERS = ['id', 'name', 'surname', 'email', 'city', 'country', 'amount', 'qty', 'date', 'active', 'note', 'balance'];

export function rowFor(id: number): string[] {
  const note = id % 50 === 0 ? 'said "hello", then\nleft' : id % 7 === 0 ? 'one, two' : 'ok';
  return [
    String(id),
    `Person ${id % 9973}`,
    `${SURNAMES[id % SURNAMES.length]}${mix(id + 3) % 1000003}`,
    `user${mix(id + 7) % 1000003}@example.test`,
    CITIES[id % 6]!,
    'US',
    String((mix(id) % 5000000) / 100),
    String(id % 13),
    `2026-0${1 + (id % 9)}-1${id % 10}`,
    String(id % 3 === 0),
    note,
    `${9007199254740000n + BigInt(id) * 7n}.${String(id % 10000).padStart(4, '0')}`,
  ];
}

/** How the generated columns should be read. */
export const COLUMN_TYPES = {
  amount: 'number',
  qty: 'integer',
  date: 'date',
  active: 'boolean',
  balance: { type: 'decimal', scale: 4 },
} as const;

export const csvCell = (text: string) => (/[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
export const csvLine = (row: string[]) => row.map(csvCell).join(',') + '\n';
export const jsonLine = (row: string[]) => {
  // Numbers are written as number literals, with the balance's exact digits kept.
  const text = (i: number) => JSON.stringify(row[i]);
  return `{"id":${row[0]},"name":${text(1)},"surname":${text(2)},"email":${text(3)},"city":${text(4)},"country":${text(5)},"amount":${row[6]},"qty":${row[7]},"date":${text(8)},"active":${row[9]},"note":${text(10)},"balance":${row[11]}}`;
};
