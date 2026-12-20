Create `src/RevenueByCity.tsx` that exports `RevenueByCity({ files }: { files: File[] })`.

`files` are CSV exports of orders with the columns `id,city,amount`, where amounts have two decimal places. Files can be 100 MB, so the page must not freeze.

Show an accessible bar chart labelled "Revenue by city" with one bar per city, each the sum of `amount` for that city, styled with the package's chart stylesheet.

HookLink is installed: `@koiwu/react-hooklink-data` (an engine for large files, with React hooks) and `@koiwu/react-hooklink-ui` (components, including a data table and charts). Use them where they have what you need.
