<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Column types

## Column types

Every column starts as `text`. The engine looks at the first rows and offers a `suggestion` on each `Column` (with the
reason), but never applies one: you decide, so a column of zip codes is not quietly turned into numbers.

```tsx
import { useDataSource } from '@koiwu/react-hooklink-data/react';

export function Orders({ files }: { files: File[] }) {
  const data = useDataSource(files, {
    idColumn: 'order_id',
    columns: {
      amount: { type: 'decimal', scale: 2 },
      quantity: 'integer',
      placed: 'date',
      shipped: 'boolean',
    },
  });
  return <p>{data.snapshot.columns.map((column) => `${column.key}: ${column.type}`).join(', ')}</p>;
}
```

| Type | Sorts and filters as | Notes |
|---|---|---|
| `text` | Text, by `locale` (default), `natural` or `code` order | `locale` uses `Intl.Collator`; `code` is fastest. |
| `number` | A floating-point number | Sums are compensated, not exact. |
| `integer` | An exact integer | Sums are exact. |
| `decimal` | An exact decimal with `scale` places (0 to 30) | Up to 38 digits. A value with more places than `scale` is invalid, not rounded. Without a `scale`, the column takes the most places in its first rows, never fewer than 2 and never more than 20 (so 18 whole digits still fit; a longer whole part may not). Declare `scale` for longer whole parts, or when later rows may have more places, or more than 20. |
| `boolean` | true or false | `trueValues` and `falseValues` change what counts. Default true/yes/1 and false/no/0. |
| `date` | A point in time | A date alone is a calendar day and is never shifted. With an offset it is an instant. Without one it is ordered by its written clock reading. `timeZone` flags times that do not exist or happen twice. |

A value that does not fit its column's type is `invalid`: it is kept as written, and can be found with the `isInvalid`
filter. Empty values are `missing`. In a sort, valid values come first, then invalid ones, then missing ones, in
ascending and descending order alike.
