import type { DataSource } from '@koiwu/react-hooklink-data';
import { MEASURES, toFilters, type DataQuery, type Measure } from './query';

export interface DataAnswerRow {
  /** The group's value, when the query groups. */
  key?: string;
  /** Rows in this group, or all rows the query matches. */
  count: number;
  sum?: string | null;
  mean?: string | null;
  min?: string | null;
  max?: string | null;
}

export interface DataAnswer {
  rows: DataAnswerRow[];
  /** Cells that are empty, or not valid for their column, among the rows matched: they are in no figure. */
  missing: number;
  invalid: number;
  /** True when there were more groups than are listed, or the data itself was cut short. */
  truncated: boolean;
  /** The data's revision these figures are of: it changes when the data is edited. */
  revision: number;
}

/** Runs a checked query in the data engine. Every figure is the engine's own exact text. */
export async function runQuery(source: DataSource, query: DataQuery, signal: AbortSignal, maxGroups: number): Promise<DataAnswer> {
  // The figures take several reads, and the data may be edited between them: only a set from one revision is given.
  for (let attempt = 0; attempt < 3; attempt++) {
    const revisions = new Set<number>();
    const answer = await read(source, query, signal, maxGroups, revisions);
    if (revisions.size <= 1) return answer;
  }
  throw new Error('The data kept changing while it was being summarised. Ask again once it has settled.');
}

async function read(source: DataSource, query: DataQuery, signal: AbortSignal, maxGroups: number, revisions: Set<number>): Promise<DataAnswer> {
  const filters = { filters: toFilters(query) };
  const measures = MEASURES.filter((fn) => query[fn] !== undefined).map((fn) => ({ fn, column: query[fn]! }));
  const columns = [...new Set(measures.map((m) => m.column))];
  if (columns.length && !source.stats) throw new Error('This data source cannot summarise columns.');
  if (query.groupBy && !source.aggregate) throw new Error('This data source cannot group rows.');

  const stats = new Map<string, Awaited<ReturnType<NonNullable<DataSource['stats']>>>>();
  for (const column of columns) {
    const found = await source.stats!(column, filters, { signal });
    revisions.add(found.revision);
    stats.set(column, found);
  }
  let missing = 0;
  let invalid = 0;
  for (const s of stats.values()) {
    missing += s.missing;
    invalid += s.invalid;
  }
  const incomplete = source.getSnapshot().incomplete;

  if (query.groupBy) {
    const result = await source.aggregate!({ groupBy: query.groupBy, measures, limit: maxGroups }, filters, { signal });
    const rows = result.groups.map((group) => {
      const row: DataAnswerRow = { key: group.key, count: group.count };
      measures.forEach((m, i) => (row[m.fn] = group.values[i] ?? null));
      return row;
    });
    revisions.add(result.revision);
    return { rows, missing, invalid, truncated: result.truncated || incomplete, revision: result.revision };
  }

  const page = await source.getRows(filters, { offset: 0, limit: 1 }, { signal });
  revisions.add(page.revision);
  const row: DataAnswerRow = { count: page.total };
  for (const m of measures) row[m.fn as Measure] = stats.get(m.column)![m.fn];
  return { rows: [row], missing, invalid, truncated: incomplete || page.partial === true, revision: page.revision };
}
