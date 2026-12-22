Create `src/PaidOrders.tsx` that exports `PaidOrders({ files }: { files: File[] })`.

`files` are CSV exports of orders with the columns `id,customer,paid,amount`, where `paid` is `yes` or `no` and amounts have two decimal places. Files can be 100 MB, so the page must not freeze, and totals must be exact.

Show, once they are known:

- in an element with `data-testid="summary"`: "N paid of M orders", such as "3 paid of 5 orders";
- in an element with `data-testid="paid-total"`: the exact total `amount` of the paid orders, with two decimal places and no thousands separators.

Hooklink is installed: `@koiwu/react-hooklink-data` (an engine for large files, with React hooks) and `@koiwu/react-hooklink-ui` (components, including a data table and charts). Use them where they have what you need.
