Create `src/LargestPayments.tsx` that exports `LargestPayments({ files }: { files: File[] })`.

`files` are CSV exports of payments with the columns `id,payer,amount`, where amounts have exactly two decimal places. Files can be 100 MB, so the page must not freeze.

Show a table labelled "Largest payments" of only the payments of at least 1000.00, largest first, 20 rows per page.

HookLink is installed: `@koiwu/react-hooklink-data` (an engine for large files, with React hooks) and `@koiwu/react-hooklink-ui` (components, including a data table and charts). Use them where they have what you need.
