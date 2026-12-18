import type { Column } from '@koiwu/react-hooklink-data';

/** A file of made-up orders, so the page can be tried without a file of your own. */
export function sampleCsv(rows: number): string {
  const cities = ['Oslo', 'Lima', 'Pune', 'Kyiv', 'Osaka', 'Lagos'];
  const out = ['order,city,amount,quantity,date'];
  for (let i = 1; i <= rows; i++) {
    const amount = (((i * 7919) % 100000) / 100).toFixed(2);
    out.push(`${i},${cities[i % cities.length]},${amount},${1 + (i % 9)},${new Date(Date.UTC(2026, 0, 1) + Math.floor(((i - 1) * 365) / rows) * 86_400_000).toISOString().slice(0, 10)}`);
  }
  return out.join('\n') + '\n';
}

export interface Picks {
  category?: string;
  number?: string;
  date?: string;
}

type Summaries = Record<string, { unique?: number; count: number }> | null;

const NUMERIC = new Set(['number', 'decimal', 'integer']);

/**
 * Which columns suit a chart, from their types and how many different values they hold: a text column with 2 to 20 values
 * for bars, a number column for a histogram and a total, a date column for a line. Suggestions only; the data is not touched.
 */
export function suggest(columns: readonly Column[], stats: Summaries): Picks {
  const picks: Picks = {};
  for (const column of columns) {
    const unique = stats?.[column.key]?.unique;
    if (!picks.category && column.type === 'text' && unique !== undefined && unique >= 2 && unique <= 20) picks.category = column.key;
    // An identifier counts up by one and says nothing as a distribution: skip a whole-number column whose every value is different.
    const rows = stats?.[column.key]?.count ?? 0;
    if (!picks.number && NUMERIC.has(column.type) && !(column.type === 'integer' && unique !== undefined && rows > 20 && unique === rows)) picks.number = column.key;
    if (!picks.date && column.type === 'date') picks.date = column.key;
  }
  return picks;
}

/** The code that draws what the page is showing, for the visitor to paste into their own app. */
export function buildSource(columns: readonly Column[], picks: Picks | null): string {
  const types = columns.filter((c) => c.type !== 'text').map((c) => `${key(c.key)}: ${specText(c)}`);
  const lines = [
    `import { useDataSource, useDataViewState } from '@koiwu/react-hooklink-data/react';`,
    `import { BarChart, Histogram, LineChart, StatCard } from '@koiwu/react-hooklink-ui/charts';`,
    `import { DataFilters, DataTable } from '@koiwu/react-hooklink-ui/table';`,
    `import '@koiwu/react-hooklink-ui/forms.css';`,
    `import '@koiwu/react-hooklink-ui/table.css';`,
    `import '@koiwu/react-hooklink-ui/charts.css';`,
    ``,
    `export function Dashboard({ files }: { files: File[] }) {`,
    `  const data = useDataSource(files, { columns: { ${types.join(', ')} } });`,
    `  const state = useDataViewState({ pageSize: 25 });`,
    `  return (`,
    `    <>`,
  ];
  if (picks?.number) lines.push(`      <StatCard data={data} state={state} column=${jsx(picks.number)} title=${jsx(`Total ${picks.number}`)} />`);
  if (picks?.category) lines.push(`      <BarChart data={data} state={state} label=${jsx(`Rows by ${picks.category}`)} groupBy=${jsx(picks.category)} />`);
  if (picks?.number) lines.push(`      <Histogram data={data} state={state} label=${jsx(`Distribution of ${picks.number}`)} column=${jsx(picks.number)} />`);
  if (picks?.date && picks.number) lines.push(`      <LineChart data={data} state={state} label=${jsx(`${picks.number} over ${picks.date}`)} x=${jsx(picks.date)} y=${jsx(picks.number)} />`);
  lines.push(`      <DataFilters data={data} state={state} />`, `      <DataTable data={data} state={state} label="Your data" editable selectable />`, `    </>`, `  );`, `}`);
  return lines.join('\n') + '\n';
}

/** A column's type as the code that sets it: a plain name, or an object when the scale or the time zone matters. */
const specText = (column: Column) => {
  const parts: string[] = [`type: ${quote(column.type)}`];
  if (column.type === 'decimal' && column.scale !== undefined) parts.push(`scale: ${column.scale}`);
  if (column.timeZone) parts.push(`timeZone: ${quote(column.timeZone)}`);
  return parts.length === 1 ? quote(column.type) : `{ ${parts.join(', ')} }`;
};
const quote = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const key = (name: string) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : quote(name));
/** A JSX string attribute. Quotes and braces in a column name are written so the code still compiles. */
const jsx = (text: string) => `{${JSON.stringify(text)}}`;
