import { useMemo, useState } from "react"
import { DateField, Select, TextField } from "@koiwu/react-hooklink-ui/forms"
import { DataTable } from "@koiwu/react-hooklink-ui/table"
import "@koiwu/react-hooklink-ui/table.css"
import { useDataViewState } from "@koiwu/react-hooklink-data/react"
import type { DataSource, SortSpec } from "@koiwu/react-hooklink-data"
import { categories, columns, money, statuses, type Ledger } from "./ledger"

function view(ledger: Ledger, filters: Filters, sort: SortSpec) {
  const {search, category, status, from, to} = filters
  const phrase = search.toLowerCase()
  const order = ledger.orders[sort.column + sort.direction]
  const matches: number[] = []
  let total = 0n
  for (const index of order) {
    const entry = ledger.entries[index]
    const cells = entry.cells
    if ((category && cells[2] !== category) || (status && cells[3] !== status) ||
        (from && cells[0] < from) || (to && cells[0] > to) ||
        (phrase && !entry.search.includes(phrase))) continue
    matches.push(index)
    total += entry.cents
  }
  const snapshot = {...ledger.snapshot, columns: ledger.snapshot.columns.slice(0, 7), rowCount: matches.length}
  const source: DataSource = {
    capabilities: {edit: false, export: false, aggregate: false, live: false},
    subscribe: () => () => {},
    dispose() {},
    getSnapshot: () => snapshot,
    async getRows(_, {offset, limit, columns: keys = columns}) {
      const rows = matches.slice(offset, offset + limit).map(row => {
        const entry = ledger.entries[row]
        return {row, id: entry.id, record: row + 1, file: 0, cells: keys.map(k => entry.cells[columns.indexOf(k)])}
      })
      return {rows, total: matches.length, columns: keys, offset, revision: snapshot.revision}
    }
  }
  return {data: {source, snapshot, switching: false}, total, count: matches.length}
}

const initial = {search: "", category: "", status: "", from: "", to: ""}
type Filters = typeof initial
const defaultSort: SortSpec = {column: "date", direction: "desc"}
const options = (labels: string[]) => labels.map(value => ({value, label: value}))

export function Transactions({ledger, category}: {ledger: Ledger; category: string}) {
  const [filters, setFilters] = useState({...initial, category})
  const state = useDataViewState({pageSize: 25})
  const sort = state.sort[0] ?? defaultSort
  const {data, total, count} = useMemo(() => view(ledger, filters, sort), [ledger, filters, sort])
  function change(key: keyof Filters, value: string) {
    setFilters({...filters, [key]: value})
    state.setPage(0)
  }
  function clear() {
    setFilters(initial)
    state.setPage(0)
  }
  const tableState = {...state, sort: [sort], toggleSort(column: string) {
    state.setSort([{column, direction: sort.column === column && sort.direction === "asc" ? "desc" : "asc"}])
  }}
  return <section className="panel transactions">
    <div className="filters">
      <TextField label="Search" type="search" placeholder="Description or ID" value={filters.search}
        onChange={e => change("search", e.target.value)}/>
      <Select label="Category" placeholder="All" options={options(categories)} value={filters.category}
        onChange={e => change("category", e.target.value)}/>
      <Select label="Status" placeholder="All" options={options(statuses)} value={filters.status}
        onChange={e => change("status", e.target.value)}/>
      <DateField label="From date" value={filters.from} onChange={e => change("from", e.target.value)}/>
      <DateField label="To date" value={filters.to} onChange={e => change("to", e.target.value)}/>
      <button onClick={clear}>Clear filters</button>
    </div>
    <div className="summary">
      <span role="status">{count} transactions</span>
      <div role="group" aria-label="Filtered total">Filtered total <strong>{money(total)}</strong></div>
    </div>
    <DataTable data={data} state={tableState} label="Transactions" labels={{empty: "No matching transactions"}} toolbar={false} rowHeight={56}
      columns={{
        date: {header: "Date", width: 125},
        description: {header: "Description", width: 260, render: (text, row) => <div className="description" title={text}>{text}<small>{row.id}</small></div>},
        category: {header: "Category", width: 125},
        status: {header: "Status", width: 135, render: text => <span className={"badge " + text}>{text}</span>},
        amount: {header: "Amount", width: 245, render: (_, row) => {
          const amount = ledger.entries[row.row].cents
          return <strong className={amount > 0n ? "positive" : ""}>{money(amount)}</strong>
        }},
        account: {header: "Account", sortable: false, width: 115},
        actions: {header: "Actions", sortable: false, width: 90, render: () => "—"}
      }}/>
  </section>
}
