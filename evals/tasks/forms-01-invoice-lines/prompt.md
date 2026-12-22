Create `src/InvoiceForm.tsx` that exports:

```ts
export type Invoice = { customer: string; lines: { description: string; amount: string }[] };
export function InvoiceForm(props: { onSubmit: (values: Invoice) => void }): JSX.Element;
```

The form has a "Customer" input and a list of invoice lines. It starts with one empty line. Each line has inputs labelled "Description 1", "Amount 1" and a button "Remove line 1" (numbered from 1, renumbered when a line is removed). An "Add line" button adds an empty line, and a "Send invoice" button submits.

Rules: the customer is required ("Enter a customer"), and every line's amount must be a number with at most two decimal places ("Enter an amount"). Show each message next to its field. When the form is valid, call `onSubmit` with the values (amounts stay strings). Messages must stay with their line when another line is removed.

Hooklink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
