// The query a model may ask for, and the check that it is one. A model's output is untrusted: anything not
// listed here is refused. A query only reads.
import type { Column, Filter, FilterOp } from '@koiwu/react-hooklink-data';

export interface DataQuery {
  filter?: Array<{ column: string; op: FilterOp; value?: string; value2?: string; values?: string[] }>;
  groupBy?: string;
  sum?: string;
  mean?: string;
  min?: string;
  max?: string;
}

export const MEASURES = ['sum', 'mean', 'min', 'max'] as const;
export type Measure = (typeof MEASURES)[number];

const TEXT_OPS: FilterOp[] = ['contains', 'equals', 'startsWith', 'endsWith', 'in'];
const ORDER_OPS: FilterOp[] = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'between'];
const BOOLEAN_OPS: FilterOp[] = ['isTrue', 'isFalse'];
const ANY_OPS: FilterOp[] = ['isPresent', 'isMissing', 'isInvalid'];

export const opsFor = (type: Column['type']): FilterOp[] => {
  if (type === 'text') return [...TEXT_OPS, ...ANY_OPS];
  if (type === 'boolean') return [...BOOLEAN_OPS, ...ANY_OPS];
  return [...ORDER_OPS, ...ANY_OPS];
};

const NUMERIC: Array<Column['type']> = ['integer', 'decimal', 'number'];

export class DataQueryError extends Error {
  override name = 'DataQueryError';
}

const refuse = (why: string): never => {
  throw new DataQueryError(`The model's query was refused: ${why}.`);
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

// A number holds about 15 digits exactly. With more, it may already have been rounded on its way here.
const exact = (value: number) =>
  Math.abs(value) <= Number.MAX_SAFE_INTEGER &&
  (Number.isInteger(value) || String(value).replace(/e.*$/, '').replace(/[-.]/g, '').replace(/^0+/, '').length <= 15);

const asText = (value: unknown, what: string): string => {
  if (typeof value === 'string') return value.length > 1000 ? refuse(`${what} is over 1000 characters`) : value;
  if (typeof value === 'number' && Number.isFinite(value) && exact(value)) return String(value);
  if (typeof value === 'boolean') return String(value);
  return refuse(`${what} must be text`);
};

/** Checks a model's tool input against the columns of the data. Throws `DataQueryError` for anything else. */
export function validateQuery(input: unknown, columns: readonly Column[]): DataQuery {
  if (!isObject(input)) return refuse('it is not an object');
  const known = new Map(columns.map((column) => [column.key, column]));
  const column = (name: unknown): Column => {
    const found = typeof name === 'string' ? known.get(name) : undefined;
    return found ?? refuse(`there is no column ${JSON.stringify(name)}`);
  };
  const query: DataQuery = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue;
    if (key === 'groupBy') {
      const names = Array.isArray(value) ? value : [value];
      if (names.length === 0) continue;
      if (names.length > 1) refuse('it groups by more than one column');
      query.groupBy = column(names[0]).key;
    } else if ((MEASURES as readonly string[]).includes(key)) {
      const found = column(value);
      const dates = (key === 'min' || key === 'max') && found.type === 'date';
      if (!NUMERIC.includes(found.type) && !dates) refuse(`${key} needs a number column, and ${found.key} is ${found.type}`);
      query[key as Measure] = found.key;
    } else if (key === 'filter') {
      if (!Array.isArray(value) || value.length > 20) refuse('filter must be a list of at most 20');
      query.filter = (value as unknown[]).map((item) => {
        if (!isObject(item)) return refuse('a filter is not an object');
        const extra = Object.keys(item).find((k) => !['column', 'op', 'value', 'value2', 'values'].includes(k));
        if (extra) refuse(`a filter has ${JSON.stringify(extra)}`);
        const found = column(item['column']);
        const op = item['op'] as FilterOp;
        if (!opsFor(found.type).includes(op)) refuse(`${JSON.stringify(op)} does not apply to the ${found.type} column ${found.key}`);
        const out: NonNullable<DataQuery['filter']>[number] = { column: found.key, op };
        if (op === 'in') {
          const values = item['values'];
          if (!Array.isArray(values) || values.length === 0) refuse('"in" needs values');
          if ((values as unknown[]).length > 100) refuse('"in" takes at most 100 values');
          out.values = (values as unknown[]).map((v) => asText(v, 'a value'));
        } else if (!BOOLEAN_OPS.includes(op) && !ANY_OPS.includes(op)) {
          out.value = asText(item['value'], `the value of ${op}`);
          if (op === 'between') out.value2 = asText(item['value2'], 'value2');
        }
        return out;
      });
    } else refuse(`it has ${JSON.stringify(key)}`);
  }
  return query;
}

export const toFilters = (query: DataQuery): Filter[] => query.filter ?? [];

/** The columns in words a model can use: keys, headers and types. No row is ever included. */
export function describeColumnsForModel(columns: readonly Column[]): string {
  return columns
    .map((c) => {
      const type = c.type === 'decimal' ? `decimal with ${c.scale} places` : c.type;
      const header = c.header === c.key ? '' : ` (header ${JSON.stringify(c.header)})`;
      return `- ${c.key}${header}: ${type}; filter with ${opsFor(c.type).join(', ')}`;
    })
    .join('\n');
}

export interface DataQueryTool {
  name: 'query_data';
  description: string;
  inputSchema: Record<string, unknown>;
}

/** The tool to offer a model, built from the columns. */
export function queryTool(columns: readonly Column[]): DataQueryTool {
  const keys = columns.map((c) => c.key);
  const numbers = columns.filter((c) => NUMERIC.includes(c.type)).map((c) => c.key);
  const ordered = columns.filter((c) => NUMERIC.includes(c.type) || c.type === 'date').map((c) => c.key);
  const one = (names: string[]) => ({ type: 'string', ...(names.length ? { enum: names } : {}) });
  return {
    name: 'query_data',
    description: `Ask for figures from the person's data. The app computes them exactly, so never add up or estimate numbers yourself. Leave out sum, mean, min and max to count rows. Columns:\n${describeColumnsForModel(columns)}`,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        filter: {
          type: 'array',
          maxItems: 20,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['column', 'op'],
            properties: {
              column: one(keys),
              op: { type: 'string', enum: [...TEXT_OPS, ...ORDER_OPS, ...BOOLEAN_OPS, ...ANY_OPS] },
              value: { type: 'string' },
              value2: { type: 'string' },
              values: { type: 'array', items: { type: 'string' } },
            },
          },
        },
        groupBy: one(keys),
        sum: one(numbers),
        mean: one(numbers),
        min: one(ordered),
        max: one(ordered),
      },
    },
  };
}
