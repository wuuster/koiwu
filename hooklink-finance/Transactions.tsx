import { useMemo, useState } from "react"
import { useAsync } from "@koiwu/react-hooklink"
import { DateField, Select, TextField } from "@koiwu/react-hooklink-ui/forms"
import { DataTable } from "@koiwu/react-hooklink-ui/table"
import "@koiwu/react-hooklink-ui/table.css"
import { useDataViewState } from "@koiwu/react-hooklink-data/react"
import type { DataSource } from "@koiwu/react-hooklink-data"
import {
  categories,
  columns,
  money,
  statuses,
  request,
  defaultSort,
  type Ledger,
} from "./ledger"

function view(ledger: Ledger, filters: Filters, order: Uint32Array) {
  const { search, category, status, from, to } = filters
  const phrase = search.toLowerCase()
  const matches: number[] = []
  let total = 0n
  for (const index of order) {
    const entry = ledger.entries[index]
    const cells = entry.cells
    if (
      (category && cells[2] !== category) ||
      (status && cells[3] !== status) ||
      (from && cells[0] < from) ||
      (to && cells[0] > to) ||
      (phrase && !entry.search.includes(phrase))
    )
      continue
    matches.push(index)
    total += entry.cents
  }
  const snapshot = {
    ...ledger.snapshot,
    columns: ledger.snapshot.columns.slice(0, 7),
    rowCount: matches.length,
  }
  const source: DataSource = {
    capabilities: { edit: false, export: false, aggregate: false, live: false },
    subscribe: () => () => {},
    dispose() {},
    getSnapshot: () => snapshot,
    async getRows(_, { offset, limit, columns: keys = columns }) {
      const rows = matches.slice(offset, offset + limit).map((row) => {
        const entry = ledger.entries[row]
        return {
          row,
          id: entry.id,
          record: row + 1,
          file: 0,
          cells: keys.map((k) => entry.cells[columns.indexOf(k)]),
        }
      })
      return { rows, total: matches.length, columns: keys, offset, revision: snapshot.revision }
    },
  }
  return { data: { source, snapshot, switching: false }, total, count: matches.length }
}

const initial = { search: "", category: "", status: "", from: "", to: "" }
type Filters = typeof initial
const options = (labels: string[]) => labels.map((value) => ({ value, label: value }))

export function Transactions({ ledger, category }: { ledger: Ledger; category: string }) {
  const [filters, setFilters] = useState({ ...initial, category })
  const state = useDataViewState({ pageSize: 25, keepSorted: true })
  const sort = state.sort[0] ?? defaultSort
  const isDefault = sort.column === "date" && sort.direction === "desc"
  const [lastOrder, setLastOrder] = useState({ ledger, rows: ledger.defaultOrder })
  const sorted = useAsync(
    async (signal) => {
      if (isDefault) return
      const order = await request<Uint32Array>(ledger.worker, { sort }, signal)
      if (!signal.aborted) setLastOrder({ ledger, rows: order })
    },
    [ledger, sort],
  )
  const order = isDefault || lastOrder.ledger !== ledger ? ledger.defaultOrder : lastOrder.rows
  const result = useMemo(() => view(ledger, filters, order), [ledger, filters, order])
  function change(key: keyof Filters, value: string) {
    setFilters({ ...filters, [key]: value })
    state.setPage(0)
  }
  function clear() {
    setFilters(initial)
    state.setPage(0)
  }
  const tableState = {
    ...state,
    sort: [sort],
    // one column at a time; with nothing chosen yet the date shows newest first, so its header turns it around
    toggleSort(column: string) {
      if (state.sort.length || column !== sort.column) state.toggleSort(column)
      else state.setSort([{ column, direction: "asc" }])
    },
  }
  return (
    <section className="panel transactions">
      <div className="filters">
        <TextField
          label="Search"
          type="search"
          placeholder="Description or ID"
          value={filters.search}
          onChange={(e) => change("search", e.target.value)}
        />
        <Select
          label="Category"
          placeholder="All"
          options={options(categories)}
          value={filters.category}
          onChange={(e) => change("category", e.target.value)}
        />
        <Select
          label="Status"
          placeholder="All"
          options={options(statuses)}
          value={filters.status}
          onChange={(e) => change("status", e.target.value)}
        />
        <DateField
          label="From date"
          value={filters.from}
          onChange={(e) => change("from", e.target.value)}
        />
        <DateField
          label="To date"
          value={filters.to}
          onChange={(e) => change("to", e.target.value)}
        />
        <button onClick={clear}>Clear filters</button>
      </div>
      {sorted.error ? <p role="alert">Unable to sort transactions.</p> : null}
      <div className="summary">
        <span role="status">{result.count} transactions</span>
        {!isDefault && sorted.loading && <span aria-live="polite">Sorting…</span>}
        <div role="group" aria-label="Filtered total">
          Filtered total <strong>{money(result.total)}</strong>
        </div>
      </div>
      <DataTable
        data={result.data}
        state={tableState}
        label="Transactions"
        labels={{ empty: "No matching transactions" }}
        toolbar={false}
        rowHeight={56}
        columns={{
          date: { header: "Date", width: 125 },
          description: {
            header: "Description",
            width: 260,
            render: (text, row) => (
              <div className="description" title={text}>
                {text}
                <small>{row.id}</small>
              </div>
            ),
          },
          category: { header: "Category", width: 125 },
          status: {
            header: "Status",
            width: 135,
            render: (text) => <span className={"badge " + text}>{text}</span>,
          },
          amount: {
            header: "Amount",
            width: 245,
            render: (_, row) => {
              const amount = ledger.entries[row.row].cents
              return <strong className={amount > 0n ? "positive" : ""}>{money(amount)}</strong>
            },
          },
          account: { header: "Account", sortable: false, width: 115 },
          actions: { header: "Actions", sortable: false, width: 90, render: () => "—" },
        }}
      />
    </section>
  )
}
