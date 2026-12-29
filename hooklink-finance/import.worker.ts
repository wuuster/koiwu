import { Engine } from "@koiwu/react-hooklink-data/engine"
import { categories, cents, columns, header, statuses, type Entry, type Ledger, type Problem, type Series } from "./ledger"

function fields(line: string) {
  const values: string[] = []
  const token = /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y
  while (true) {
    const match = token.exec(line)
    if (!match) return null
    values.push(match[1] === undefined ? match[2] : match[1].replaceAll('""', '"'))
    if (!match[3]) return values
  }
}

function validate(text: string) {
  const lines = text.split(/\r\n|\n|\r/)
  if (lines[0] !== header) throw new Error("Check the CSV header and try again.")
  const ids = new Set<string>()
  const problems: Problem[] = []
  const rows: string[][] = []
  let skipped = 0
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue
    const values = fields(lines[i])
    const fail = (field: string, problem: string) => problems.push({line: i + 1, field, problem})
    if (!values || values.length !== 7) {
      fail("row", "Expected seven CSV fields with valid quoting.")
      skipped++
      continue
    }
    const [id, date, description, category, status, amount, account] = values
    const before = problems.length
    if (!id.trim()) fail("id", "Enter an ID.")
    else if (ids.has(id)) fail("id", "Duplicate ID.")
    ids.add(id)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000") ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)
      fail("date", "Use a valid calendar date in YYYY-MM-DD format.")
    if (!description.trim() || [...description].length > 80) fail("description", "Enter 1 to 80 characters.")
    if (!categories.includes(category)) fail("category", "Choose a listed category.")
    if (!statuses.includes(status)) fail("status", "Choose a listed status.")
    if (!/^-?\d{1,15}(?:\.\d{1,2})?$/.test(amount) || cents(amount) === 0n)
      fail("amount", "Enter a nonzero amount with up to 15 digits and two decimal places.")
    if (!/^\d{8,12}$/.test(account)) fail("account", "Use 8 to 12 digits.")
    if (problems.length !== before) skipped++
    else rows.push([date, description, category, status, amount, "•••• " + account.slice(-4), "", id, date.slice(0, 7)])
  }
  return { rows, problems, skipped }
}

function index(entries: Entry[]) {
  const orders: Record<string, Uint32Array> = {}
  const ids = entries.map((_, i) => i)
  const compare = (a: string | bigint, b: string | bigint) => a < b ? -1 : a > b ? 1 : 0
  ids.sort((a,b) => compare(entries[a].id, entries[b].id))
  for (const [column, position] of columns.slice(0, 5).map((name, i) => [name, i] as const)) {
    const value = (i: number) => column === "amount" ? entries[i].cents : entries[i].cells[position]
    const sorted = ids.slice().sort((a,b) => compare(value(a), value(b)))
    orders[column + "asc"] = Uint32Array.from(sorted)
    // Reverse groups, keeping the ID order within each group.
    const descending = new Uint32Array(sorted.length)
    let end = sorted.length
    while (end > 0) {
      let start = end - 1
      while (start > 0 && value(sorted[start - 1]) === value(sorted[end - 1])) start--
      for (let i = start; i < end; i++) descending[sorted.length - end + i - start] = sorted[i]
      end = start
    }
    orders[column + "desc"] = descending
  }
  return orders
}

async function read(file: File): Promise<Ledger> {
  if (!file.size) throw new Error("Choose a nonempty CSV file.")
  const { rows, skipped, problems } = validate(await file.text())
  const csv = [columns.concat("id", "month").join(",")]
  for (const row of rows) csv.push(row.map(cell => '"' + cell.replaceAll('"', '""') + '"').join(","))
  const engine = new Engine({columns: {amount: {type: "decimal", scale: 2}}})
  try {
    await engine.open([new File([csv.join("\n")], "ledger.csv")])
    const snapshot = engine.getSnapshot()
    if (snapshot.incomplete || snapshot.rowCount !== rows.length) throw new Error("Unable to read all rows.")
    const entries: Entry[] = []
    for (let offset = 0; offset < rows.length; offset += 10000) {
      const page = await engine.getRows({}, {offset, limit: 10000})
      for (const {cells} of page.rows) {
        const id = cells[7]
        entries.push({id, cells: cells.slice(0, 7), cents: cents(cells[4]), search: (id + "\n" + cells[1]).toLowerCase()})
      }
    }
    const completed = {column: "status", op: "equals" as const, value: "Completed"}
    const negative = {column: "amount", op: "lt" as const, value: "0"}
    async function totals(groupBy: string, expenses: boolean): Promise<Series> {
      const filters = expenses ? [completed, negative] : [completed]
      const result = await engine.aggregate({groupBy, measures: [{column: "amount", fn: "sum"}], limit: 100000}, {filters})
      return result.groups.map(group => [group.key, cents(group.values[0]!)])
    }
    const spending: Series = (await totals("category", true)).map(([key, value]) => [key, -value])
    spending.sort((a,b) => a[1] > b[1] ? -1 : a[1] < b[1] ? 1 : 0)
    const months = await totals("month", false)
    months.sort((a,b) => a[0].localeCompare(b[0]))
    const outgoing = spending.reduce((sum, [,v]) => sum - v, 0n)
    const income = months.reduce((sum, [,v]) => sum + v, 0n) - outgoing
    return {snapshot, entries, orders: index(entries), spending, months, outgoing, income, skipped, problems}
  } finally {
    engine.dispose()
  }
}

self.onmessage = async ({data}: MessageEvent<File>) => {
  try {
    const ledger = await read(data)
    self.postMessage(ledger, {transfer: Object.values(ledger.orders).map(order => order.buffer)})
  } catch (error) {
    self.postMessage({error: error instanceof Error && error.message.startsWith("Check the CSV")
      ? error.message : "Unable to read this file. Choose a nonempty CSV and try again."})
  }
}
