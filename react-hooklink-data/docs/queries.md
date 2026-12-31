<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Sorting, filtering, search, selection and summaries

## Sorting, filtering and search

`useDataViewState` holds the query and the page, and `useDataView` asks the source for it. Changing the query goes back
to the first page, and a request that is replaced is cancelled, so an old answer never replaces a newer one.

```tsx
import { useDataSource, useDataView, useDataViewState } from '@koiwu/react-hooklink-data/react';

export function Search({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const state = useDataViewState({ pageSize: 25, sort: [{ column: 'amount', direction: 'desc' }] });
  const view = useDataView(data, state.query, { offset: state.offset, limit: state.pageSize });

  return (
    <div>
      <input
        type="search"
        aria-label="Search every column"
        value={state.search}
        onChange={(event) => state.setSearch(event.target.value)}
      />
      <button type="button" onClick={() => state.setColumnFilter('amount', { op: 'between', value: '100', value2: '500' })}>
        Between 100 and 500
      </button>
      <button type="button" onClick={() => state.setColumnFilter('amount', null)}>
        Clear the filter
      </button>
      <p>
        {view.total.toLocaleString()} rows{view.stale ? ' (updating)' : ''}
      </p>
    </div>
  );
}
```

| Filter `op` | Keeps rows where the column |
|---|---|
| `contains`, `startsWith`, `endsWith`, `equals` | has that text (ignoring case unless `caseSensitive`) |
| `in` | equals one of `values` |
| `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `between` | compares with `value` (and `value2`), read the way the column reads its own values |
| `isTrue`, `isFalse` | is that boolean |
| `isPresent`, `isMissing`, `isInvalid` | has a usable value, no value, or a value that does not fit the type |

Add `not: true` to any filter to keep the rows that do not match. All filters must match. `search` keeps rows where
any column contains the text, ignoring case; `searchColumns` names the only columns it looks in, so that an account
number, say, is not matched. The `File` column of joined files is searched only when it is named there.
Named text columns can preload after a page request. Default and mixed searches cache lowercase cell text on first use when memory allows. Edits discard that cache.
`useDataViewState` takes `searchColumns` too, and `tieBreak` (the order of rows that tie in the chosen sort, and of all
rows before one is chosen) and `keepSorted` (`toggleSort` goes ascending, descending, ascending, never back to off).

Sorting is stable: rows that compare equal stay in file order, and a descending sort reverses only the comparison.
Sort several columns by passing several `SortSpec`s, or with `toggleSort(column, { additive: true })`.

## Selection

`state.selection` remembers selected rows by `DataRow.id`, so it survives sorting, filtering and paging. `selectAll()`
selects every row the current query matches, however many, and is stored as "all except these": it takes constant
memory. Changing the filters or the search clears the selection, because it would mean different rows. Changing the sort keeps it.

## Summaries

```tsx
import { useDataSource, useDataSummary } from '@koiwu/react-hooklink-data/react';

export function Total({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const summary = useDataSummary(data, 'amount');
  const stats = summary.stats;
  return stats ? (
    <dl>
      <dt>Rows with an amount</dt>
      <dd>{stats.count.toLocaleString()}</dd>
      <dt>Total</dt>
      <dd>{stats.sum}</dd>
      <dt>Missing or invalid</dt>
      <dd>{stats.missing + stats.invalid}</dd>
    </dl>
  ) : (
    <p>Working…</p>
  );
}
```

`stats` gives count, missing, invalid, min, max, sum and mean as text, a distinct count when asked (`{ unique: true }`)
and a true count for booleans. The sum is exact for integers and decimals; the mean is rounded. For plain numbers a sum or mean is right even when a running total passes the largest number on the way (1e308 + 1e308 − 1e308), and is empty (`null`) when the answer itself is past it. Pass the query to summarise only the rows it
matches. `source.aggregate({ groupBy, measures })` groups and sums, with at most 1,000 groups unless you raise `limit`.

## Starting state and reset

`useDataViewState` takes the starting `pageSize`, `sort`, `filters` and `search`, and `reset()` returns to them with no
selection. It does not write to storage. Saving a view is up to you, and a filter value can be personal, so decide
which ones are kept.

Every prop and return value: [api.md](api.md).
