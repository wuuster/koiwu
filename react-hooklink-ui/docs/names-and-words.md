# Names and words

What the controls are called by default, how to change a word, and what is left to you. Tests and screen readers
find a control by these names, so check them here rather than in the built files.

## What controls are called

| Control | Accessible name |
|---|---|
| Any form field | its `label` |
| `FileDrop` | a group named by `label`, holding a button named "Choose a file, <label>" ("Choose files, <label>" with `multiple`). The hidden file input carries `label` too, so `getByLabelText(label)` finds it. |
| Chart | a group named by its `label`; its button is "View <label> as table", then "View <label> as chart" |
| `DataTable` | a table named by `label` (`tableLabel` for a chart's table); the search box is "Search"; a column header is the column's name |
| `Switch` | `role="switch"` named by `label` |

## Changing the words

Pass `labels` with only the words to change.

```tsx
import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { DataTable } from '@koiwu/react-hooklink-ui/table';

export function Entries({ files }: { files: File[] }) {
  const data = useDataSource(files);
  return (
    <DataTable
      data={data}
      label="Entries"
      labels={{
        rowCount: (shown, total) => (shown === total ? `${total} entries` : `${shown} of ${total} entries`),
        settled: (total, rows, sort) => `${sort ? `${sort}. ` : ''}${total === rows ? `${total} entries` : `${total} of ${rows} entries`}`,
        empty: 'No entries yet.',
      }}
    />
  );
}
```

`rowCount` is the count shown under the table; `settled` is what is announced when a search, filter or sort has
finished, so change both. The table's defaults: "Search", "1,234 rows", "3 of 1,234 rows", "No rows match.", "This
file has no rows.", "Clear filters", "Sort by <column>" (the header button's tooltip), "Sorted by <column>,
ascending". All of them are in `TableLabels`.

A chart's words are in `ChartLabels`. `viewAsTable` and `viewAsChart` take a string, or a function of the chart's
label. What a bar or slice says, and its table, use the `format` prop for values.

A column's header is the file's column name. To call it something else, give `columns={{ po: { header: 'Purchase order' } }}`, by column key.

## Dark theme

It follows `prefers-color-scheme`. To force one, set `data-hl-theme="light"` or `data-hl-theme="dark"` on `<html>`
or any ancestor; no class and no provider.

## Not provided

- **Arithmetic between columns**, such as hours × rate. Do it in whole units with `BigInt`, never floating point, before the data reaches the table: cents for money, then write it back as a decimal string.
- **Writing rows into a data source.** `useDataSource` takes files; to show rows you hold, write them as a CSV or NDJSON `File`.
