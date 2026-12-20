Create `src/PaymentsTotal.tsx` that exports `PaymentsTotal({ files }: { files: File[] })`.

`files` are CSV exports of payments with the columns `id,payer,amount`. Amounts have up to 4 decimal places, and a file can be 100 MB with totals far beyond what a JavaScript number holds exactly, so the page must not freeze and the total must be exact.

Show the rows in a table labelled "Payments", and above it the exact total of `amount`, as text with all four decimal places (such as `1234.5600`, with no thousands separators), in an element with `data-testid="total"`. Show nothing in that element until the total is known.

HookLink is installed: `@koiwu/react-hooklink-data` (an engine for large files, with React hooks) and `@koiwu/react-hooklink-ui` (components, including a data table and charts). Use them where they have what you need.
