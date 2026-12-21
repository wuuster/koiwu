import { useState } from 'react';
import { useDataViewState, type UseDataSource } from '@koiwu/react-hooklink-data/react';
import { Switch } from '@koiwu/react-hooklink-ui/forms';
import { DataFilters, DataTable, type ColumnConfig, type ColumnState } from '@koiwu/react-hooklink-ui/table';
import { DataLab } from './Lab';

// #region table-pages table-scroll table-edit table-columns table-filters table-selection
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Each column can be given a header, width, alignment, pinning and a render function. The value is always the file's text. */
const columns: Record<string, ColumnConfig> = {
  id: { header: 'Order', width: 90, align: 'end', pinned: true },
  date: { header: 'Date', width: 120 },
  city: { header: 'City', width: 110 },
  category: { header: 'Category', width: 120 },
  channel: { header: 'Channel', width: 100 },
  customer: { header: 'Customer', width: 150 },
  quantity: { header: 'Qty', width: 80, align: 'end' },
  amount: { header: 'Amount', width: 130, align: 'end', render: (text) => (text ? money.format(Number(text)) : '') },
  unit_price: { header: 'Unit price', width: 120, align: 'end' },
  discount: { header: 'Discount', width: 110, align: 'end', render: (text) => (Number(text) ? `${Math.round(Number(text) * 100)}%` : '–') },
  rating: { header: 'Rating', width: 120, render: (text) => (text ? '★'.repeat(Number(text)) : '–') },
  express: { header: 'Express', width: 110, render: (text) => (text === 'true' ? '⚡ Express' : '') },
  status: {
    header: 'Status',
    width: 120,
    render: (text) => <span className={`badge ${text.toLowerCase()}`}>{text}</span>,
  },
};
// #endregion

// #region table-pages
function PagedTable({ data }: { data: UseDataSource }) {
  return (
    <DataTable
      data={data}
      label="Orders"
      columns={columns}
      initialState={{ pageSize: 10, sort: [{ column: 'date', direction: 'desc' }] }}
      pageSizes={[10, 25, 50, 100]}
      exportName="orders"
    />
  );
}
// #endregion

// #region table-scroll
function ScrollingTable({ data }: { data: UseDataSource }) {
  // Only the rows in view are drawn, and only those are asked of the worker.
  return <DataTable data={data} label="All orders" mode="scroll" rowHeight={40} columns={columns} toolbar={{ search: true, columns: true }} />;
}
// #endregion

// #region table-edit
function EditableTable({ data }: { data: UseDataSource }) {
  // Edits live in the engine, not in the file. Undo and redo are in the toolbar, and Ctrl+Z works too.
  return (
    <DataTable
      data={data}
      label="Editable orders"
      editable
      initialState={{ pageSize: 8 }}
      columns={{
        ...columns,
        id: { ...columns.id, editable: false },
        city: { ...columns.city, validate: (value) => (value.trim() ? undefined : 'A city is required') },
        quantity: { ...columns.quantity, validate: (value) => (Number(value) >= 1 ? undefined : 'At least 1') },
        amount: { ...columns.amount, editable: false },
      }}
    />
  );
}
// #endregion

// #region table-columns
function ColumnControls({ data }: { data: UseDataSource }) {
  const [columnState, setColumnState] = useState<ColumnState>({ pinned: ['id'], hidden: ['customer', 'channel'] });

  return (
    <div className="stack">
      <div className="row">
        <button onClick={() => setColumnState({ pinned: ['id', 'date'], hidden: [] })}>Pin order and date</button>
        <button onClick={() => setColumnState({ hidden: ['customer', 'channel', 'discount', 'unit_price', 'rating', 'express'] })}>Compact</button>
        <button onClick={() => setColumnState({})}>Reset</button>
      </div>
      <DataTable
        data={data}
        label="Orders with controlled columns"
        columns={columns}
        columnState={columnState}
        onColumnStateChange={setColumnState}
        initialState={{ pageSize: 6 }}
        toolbar={{ search: false, filters: false, columns: true, export: false }}
      />
      <p className="lnote"><code>{JSON.stringify(columnState)}</code></p>
    </div>
  );
}
// #endregion

// #region table-filters
function OutsideFilters({ data }: { data: UseDataSource }) {
  // The page owns the view state, so its own controls, a table and a pager all read the same query.
  const state = useDataViewState({ pageSize: 8 });

  return (
    <div className="stack">
      <DataFilters data={data} state={state} columns={['city', 'category', 'status', 'amount']} label="Filter the orders" />
      <DataTable data={data} label="Filtered orders" state={state} columns={columns} toolbar={{ search: true, filters: false, columns: false, export: true }} />
      <p className="lnote">{state.filters.length} filter{state.filters.length === 1 ? '' : 's'} on. <button onClick={state.reset}>Clear everything</button></p>
    </div>
  );
}
// #endregion

// #region table-selection
function Selection({ data }: { data: UseDataSource }) {
  const state = useDataViewState({ pageSize: 8 });
  const [rowActions, setRowActions] = useState(true);

  return (
    <div className="stack">
      <Switch label="Show the selection bar" checked={rowActions} onChange={(event) => setRowActions(event.target.checked)} />
      <DataTable data={data} label="Orders you can pick" state={state} selectable={rowActions} columns={columns} toolbar={{ search: true, columns: false, filters: false, export: true }} />
      <p role="status" className="lnote">
        {state.selection.all ? 'Every matching row is selected.' : `${state.selection.ids.size} row${state.selection.ids.size === 1 ? '' : 's'} picked.`}{' '}
        <button onClick={state.clearSelection}>Clear</button> <button onClick={state.selectAll}>Select all matching</button>
      </p>
    </div>
  );
}
// #endregion

export function TableLab() {
  return (
    <>
      <DataLab id="table-pages" wide title="Pages, sorting, search and filters" hint="Click a header to sort, shift-click to add a second sort. Use Filters for per-column conditions, Columns to hide or pin, and Export for a CSV of what you see.">
        {(data) => <PagedTable data={data} />}
      </DataLab>
      <DataLab id="table-scroll" wide title="Scroll through every row" hint="Switch the sample to 500,000 rows and drag the scrollbar to the end. The table keeps 20 or so rows in the page; the worker sends only what is in view.">
        {(data) => <ScrollingTable data={data} />}
      </DataLab>
      <DataLab id="table-edit" wide title="Editing with undo and redo" hint="Press Enter or double-click a cell to edit it. Try an empty city or a quantity of 0. Then use Undo and Redo in the toolbar.">
        {(data) => <EditableTable data={data} />}
      </DataLab>
      <DataLab id="table-columns" wide title="Pin, hide and resize columns" hint="Drag a header edge, or use its narrower and wider buttons. The state is yours to keep, in a URL or in storage.">
        {(data) => <ColumnControls data={data} />}
      </DataLab>
      <DataLab id="table-filters" wide title="Filters outside the table" hint="DataFilters is a separate part that shares one view state with the table. Set a condition in the panel and the table narrows; ColumnFilter, the control inside each header filter, is exported too.">
        {(data) => <OutsideFilters data={data} />}
      </DataLab>
      <DataLab id="table-selection" wide title="Choosing rows" hint="Tick rows, or the page checkbox. “Select all matching” covers rows you have not scrolled to, and the engine counts them.">
        {(data) => <Selection data={data} />}
      </DataLab>
    </>
  );
}
