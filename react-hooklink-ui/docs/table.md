<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Data table

## Data table

`DataTable` shows the rows of a CSV, JSON or NDJSON file of any size, using the engine in
[`@koiwu/react-hooklink-data`](../../react-hooklink-data/AGENTS.md). Sorting, filtering, searching and editing are done by
the engine in a worker, so the page stays responsive on a 100 MB file. It is a separate import, so a site that only
uses forms does not carry it:

```bash
npm install @koiwu/react-hooklink-ui @koiwu/react-hooklink @koiwu/react-hooklink-data
```

```tsx
import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';

export function Orders({ files }: { files: File[] }) {
  const data = useDataSource(files);
  return <DataTable data={data} label="Orders" />;
}
```

It is a plain `<table>` with `aria-rowcount` and `aria-rowindex`, so the whole file is described to a screen reader
even though a page of it is drawn. Pass `editable` and it becomes a grid with one tab stop and the arrow keys
(see [Keyboard](table.md#keyboard)).

### Pages or scrolling

`mode="pages"` (the default) shows one page at a time with a page size menu and the page links from
[`Pagination`](components/progress-loading-steps-and-pages.md#progress-loading-steps-and-pages). `mode="scroll"` scrolls through every row and draws only those in
view. Rows do not wrap, so every row has the same height (`rowHeight`, 40 pixels by default) and the scroll bar is
exact. A file with more than about 250,000 rows would need a taller scroll area than browsers allow (they stop between
17 and 33 million pixels), so above that the table maps the scroll bar to the rows in proportion: the bar is capped at
10 million pixels, and dragging it to the middle shows the middle of the file.

```tsx
import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { DataTable } from '@koiwu/react-hooklink-ui/table';

export function Everything({ files }: { files: File[] }) {
  const data = useDataSource(files);
  return <DataTable data={data} label="Transactions" mode="scroll" rowHeight={32} />;
}
```

The height of a scrolling table is the CSS variable `--hl-table-height` (28rem by default).

### Sorting, filtering and searching

Pressing a column heading sorts by it, again reverses it, and Shift with the press adds a second sort. A heading
says its state with `aria-sort`. The **Filters** button shows a filter under each heading, with the operators that
fit the column's type (a number is "at least" or "between", a boolean is "is true"). The search box looks in every
column. Typing waits `searchDelay` milliseconds (50) before it asks the engine, and a query that has been overtaken is cancelled. Name `searchColumns` for the fastest search of a large file.

Three settings of the view state change this. Give them to `useDataViewState`, or as `initialState` when the table
keeps its own:

```tsx
import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { DataTable } from '@koiwu/react-hooklink-ui/table';

export function Ledger({ files }: { files: File[] }) {
  const data = useDataSource(files);
  return (
    <DataTable
      data={data}
      label="Ledger"
      initialState={{
        searchColumns: ['id', 'description'], // an account number is not matched
        tieBreak: [{ column: 'id', direction: 'asc' }], // the order of rows that tie, and before any sort is chosen
        keepSorted: true, // a heading goes ascending, descending, ascending: never back to off
      }}
    />
  );
}
```

To put the filters somewhere else, share the view state with `DataFilters`:

```tsx
import { useDataSource, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { DataFilters, DataTable } from '@koiwu/react-hooklink-ui/table';

export function WithSidebar({ files }: { files: File[] }) {
  const data = useDataSource(files);
  const state = useDataViewState({ pageSize: 50 });
  return (
    <div style={{ display: 'flex', gap: '1rem' }}>
      <DataFilters data={data} state={state} columns={['city', 'amount']} />
      <DataTable data={data} state={state} label="Orders" toolbar={{ search: true, columns: true }} />
    </div>
  );
}
```

### Columns

The **Columns** button shows or hides each column, pins up to six at the start while the rest scroll sideways, and
makes a column narrower or wider by 20 pixels (the keyboard way to resize; dragging the edge of a heading, and double
clicking it to reset, is for the mouse). What a person chose is plain data you can keep and give back:

```tsx
import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { DataTable, type ColumnState } from '@koiwu/react-hooklink-ui/table';
import { useState } from 'react';

export function Remembered({ files }: { files: File[] }) {
  const data = useDataSource(files);
  const [columns, setColumns] = useState<ColumnState>(() => JSON.parse(localStorage.getItem('orders-columns') ?? '{}'));
  return (
    <DataTable
      data={data}
      label="Orders"
      columnState={columns}
      onColumnStateChange={(next) => {
        setColumns(next);
        localStorage.setItem('orders-columns', JSON.stringify(next));
      }}
      columns={{
        amount: { header: 'Amount (USD)', render: (text) => `$${text}` },
        notes: { sortable: false, filterable: false, editable: false },
      }}
    />
  );
}
```

`columns` holds the app's settings by column key: `header`, `width`, `align`, `editable`, `validate`, `render`,
`sortable`, `filterable`, `hidden` and `pinned`. Leave out `columnState` and the table keeps its own.

### Choosing rows

`selectable` adds a column of check boxes. The one in the heading chooses the page; then a bar offers **Select all N
rows**, which means every row the current filter matches, and it stays cheap on a million rows because the table keeps
"all except these" rather than a list. **Copy** puts the chosen rows that are loaded on the clipboard as text a
spreadsheet pastes, and the count is announced each time it changes.

### Editing

`editable` lets a cell be changed: Enter or F2 (or a double click) opens it, Enter saves, Escape puts it back, and a
value that does not fit the column ("12.345" in a two-decimal column) is refused with a message tied to the cell.
Add your own rule with `validate`. Edits go through the engine's history, so **Undo** and **Redo** (and Ctrl or
Command with Z, and Shift with Z or Y) work, an edited cell is marked, and a cell somebody else changed first is not
overwritten. Edits stay in the page; the file on disk is not touched, and **Export CSV** saves the current rows.

An open edit belongs to its file, its question, its row and its column. Open another file, sort, filter, search, turn a page
or hide the column it is in, and the edit is dropped (it is never shown on, or saved to, another row or file). When another
file is opened the table also forgets its place in the grid, its chosen rows, its page and its scroll; the sort, filters and
search of a table that keeps its own state start again. If you pass your own `state`, the table clears the chosen rows but
the sort, filters and search are yours: call `state.reset()` when you open another file.

### Empty, loading and error states

The table says in words what is going on: no file chosen, the file being read (with a progress bar and a note while
only the first rows are known), a file with no rows, a filter that matches nothing (with a button to clear it), records
the engine left out, and an error with its reason (`role="alert"`). All the words are in `labels`, so a translation
replaces them.

To put your own there, pass `emptyState`. It is told whether a search or filter is on and can clear them; return
`null` when the page says it elsewhere:
`<DataTable emptyState={({ filtered }) => (filtered ? 'No matches' : null)} />`.

### Keyboard

| Key | In the grid (`editable`) |
|---|---|
| Arrow keys | Move one cell (the Left and Right arrows swap in a right-to-left page) |
| Home, End | First and last cell of the row |
| Ctrl or Command with Home or End | First and last cell of the table |
| Page Up, Page Down | A page or a screenful up or down; in pages mode it moves to the next page |
| Enter, F2 | Edit the cell; Enter in the editor saves, Escape cancels |
| Space (on a check box) | Choose the row |
| Ctrl or Command with Z | Undo; with Shift, or with Y, redo |

The grid is one tab stop, so Tab leaves it in one press and comes back to the last cell. Headings, filters and the
toolbar are ordinary controls in the tab order. A table that is not `editable` has no grid keys: it is a plain table
that is read with the usual table commands.

### What is announced

One polite message, half a second after changes stop: "Sorted by amount, ascending. 1,240,000 rows", or "42 of
1,240,000 rows" after a filter. Reading a big file says so at the start and halfway, and the row count when it is
done, not at every step. Page changes, edits, undo, choosing rows and copying each say so once.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function ColumnFilter({ column, header, filter, onChange, labels, className, classNames }: ColumnFilterProps): react.JSX.Element

function DataFilters({ data, state, columns, label, labels, className, classNames }: DataFiltersProps): react.JSX.Element

function DataTable({ searchDelay, data, label, state: given, initialState, columns: configs, columnState, defaultColumnState, onColumnStateChange, mode, pageSizes, rowHeight, editable, selectable, toolbar, exportName, labels, emptyState, className, classNames, }: DataTableProps): react.JSX.Element

const operatorsFor: (type: Column["type"]) => readonly Operator[]

interface ColumnFilterProps {
    column: Column;
    /** The name of the column in the page's words. Default: its header. */
    header?: string;
    /** The filter now in force on this column, if any. */
    filter: Filter | undefined;
    /** Called, after a short pause in typing, with the filter, or with null when there is none. */
    onChange: (filter: Omit<Filter, 'column'> | null) => void;
    labels?: Partial<TableLabels>;
    className?: string;
    classNames?: ClassNames<ColumnFilterPart>;
}

interface DataFiltersProps {
    data: UseDataSource;
    /** The same state the table uses. */
    state: Pick<UseDataViewState, 'filters' | 'setColumnFilter' | 'setFilters'>;
    /** Keys of the columns to offer. Default: all. */
    columns?: string[];
    /** The group's name. Default: "Filters". */
    label?: string;
    labels?: Partial<TableLabels>;
    className?: string;
    classNames?: ClassNames<DataFiltersPart>;
}

interface DataTableProps {
    /** The data from `useDataSource`. */
    data: UseDataSource;
    /** The table's name, read aloud and shown to nobody: "Orders". */
    label: string;
    /** The view's state from `useDataViewState`, when something else on the page shares it (filters, a chart). Leave it out and the table keeps its own. */
    state?: UseDataViewState;
    /** The starting page size, sort, filters and search, when the table keeps its own state. */
    initialState?: DataViewStateOptions;
    /** Settings by column key. */
    columns?: Record<string, ColumnConfig>;
    /** Which columns are hidden, how wide, and which are pinned, when you save them. */
    columnState?: ColumnState;
    defaultColumnState?: ColumnState;
    onColumnStateChange?: (state: ColumnState) => void;
    /** `'pages'` shows one page at a time (default). `'scroll'` scrolls through all the rows, drawing only those in view. */
    mode?: 'pages' | 'scroll';
    /** The page sizes to offer. Default 25, 50, 100, 200. */
    pageSizes?: number[];
    /** Height of a row in pixels. Rows do not wrap, so every row has this height. Default 40. */
    rowHeight?: number;
    /** Cells can be edited. Turns the table into a grid with arrow keys. */
    editable?: boolean;
    /** A column of check boxes to choose rows. */
    selectable?: boolean;
    /** Which parts of the toolbar to show. All by default. */
    toolbar?: boolean | {
        search?: boolean;
        filters?: boolean;
        columns?: boolean;
        export?: boolean;
    };
    /** Milliseconds the search box waits after a key before it asks the engine. Default 50. */
    searchDelay?: number;
    /** The file name of an export. Default: "export.csv". */
    exportName?: string;
    labels?: Partial<TableLabels>;
    /** What to show when there are no rows, in place of the built-in words and "Clear filters" button. Return `null` to show nothing. */
    emptyState?: (state: {
        filtered: boolean;
        clearFilters: () => void;
    }) => ReactNode;
    className?: string;
    classNames?: ClassNames<DataTablePart>;
}

interface TableLabels {
    search: string;
    filters: string;
    hideFilters: string;
    columns: string;
    undo: string;
    redo: string;
    exportCsv: string;
    noFile: string;
    /** Shown while the file is read, with how far along it is from 0 to 100. */
    reading: (percent: number) => string;
    partial: string;
    incomplete: (left: number) => string;
    empty: string;
    noMatches: string;
    clearFilters: string;
    rowCount: (shown: number, total: number) => string;
    /** The count of the rows chosen. */
    selected: (count: number) => string;
    selectPage: string;
    selectRow: (row: number) => string;
    selectAll: (total: number) => string;
    clearSelection: string;
    copy: string;
    copied: (rows: number) => string;
    sortBy: (header: string) => string;
    sortedBy: (header: string, direction: 'ascending' | 'descending') => string;
    resize: (header: string) => string;
    narrower: string;
    wider: string;
    show: string;
    pin: string;
    rowsPerPage: string;
    page: (page: number, count: number) => string;
    edited: string;
    edit: (header: string) => string;
    cantEdit: string;
    filterOperator: (header: string) => string;
    filterValue: (header: string) => string;
    filterValueTo: (header: string) => string;
    clearFilter: (header: string) => string;
    /** What is said after a pause when the rows shown change: the count and the order. */
    settled: (total: number, rows: number, sort: string) => string;
    error: string;
    loadingRows: string;
}

type ClassNames<Part extends string> = Partial<Record<Part, string>>

type ColumnFilterPart = 'root' | 'operator' | 'value' | 'clear'

type DataFiltersPart = 'root' | 'legend' | 'item' | 'label'

interface ColumnConfig {
    /** The heading. Default: the header in the file. */
    header?: string;
    /** Width in pixels when the person has not changed it. */
    width?: number;
    align?: 'start' | 'end' | 'center';
    /** Whether the cells can be edited. Default: what the table says. */
    editable?: boolean;
    /** An extra check on an edit, after the check for the column's type. Return the message to show, or nothing. */
    validate?: (value: string, row: DataRow) => string | undefined;
    /** Shows a cell as something other than its text, such as a formatted amount. Editing still works on the text. */
    render?: (text: string, row: DataRow) => ReactNode;
    sortable?: boolean;
    filterable?: boolean;
    /** Hidden until the person shows it, unless the saved state says otherwise. */
    hidden?: boolean;
    pinned?: boolean;
}

interface ColumnState {
    /** Keys of the columns that are hidden. */
    hidden?: string[];
    /** Widths in pixels, by key. */
    widths?: Record<string, number>;
    /** Keys of the columns kept at the start while the rest scroll sideways. */
    pinned?: string[];
}

type DataTablePart = 'root' | 'toolbar' | 'search' | 'button' | 'count' | 'selection' | 'notice' | 'scroller' | 'table' | 'head' | 'headerCell' | 'sort' | 'row' | 'cell' | 'footer' | 'empty'
```
