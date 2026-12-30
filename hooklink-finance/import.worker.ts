import type { SortSpec } from "@koiwu/react-hooklink-data"
import { Engine } from "@koiwu/react-hooklink-data/engine"
import {
  categories,
  cents,
  columns,
  header,
  statuses,
  defaultSort,
  problemPageSize,
  type Request,
  type Entry,
  type Ledger,
  type Problem,
  type Series,
} from "./ledger"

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
    const fail = (field: string, problem: string) =>
      problems.push({ line: i + 1, field, problem })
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
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date.startsWith("0000") ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      fail("date", "Use a valid calendar date in YYYY-MM-DD format.")
    if (!description.trim() || [...description].length > 80)
      fail("description", "Enter 1 to 80 characters.")
    if (!categories.includes(category)) fail("category", "Choose a listed category.")
    if (!statuses.includes(status)) fail("status", "Choose a listed status.")
    if (!/^-?\d{1,15}(?:\.\d{1,2})?$/.test(amount) || cents(amount) === 0n)
      fail("amount", "Enter a nonzero amount with up to 15 digits and two decimal places.")
    if (!/^\d{8,12}$/.test(account)) fail("account", "Use 8 to 12 digits.")
    if (problems.length !== before) skipped++
    else
      rows.push([
        date,
        description,
        category,
        status,
        amount,
        "•••• " + account.slice(-4),
        "",
        id,
        date.slice(0, 7),
      ])
  }
  return { rows, problems, skipped }
}

const engine = new Engine({ columns: { amount: { type: "decimal", scale: 2 } } })
let problems: Problem[] = []

// Query.sort handles ID ties. The local search index needs only row numbers because
// the engine's search spans all columns, including status and account.
async function order(sort: SortSpec) {
  const query = {
    sort: [
      { ...sort, collation: "code" as const },
      { column: "id", direction: "asc" as const, collation: "code" as const },
    ],
  }
  const result = new Uint32Array(engine.getSnapshot().rowCount)
  for (let offset = 0; offset < result.length; offset += 10000) {
    const page = await engine.getRows(query, { offset, limit: 10000, columns: [] })
    page.rows.forEach((row, i) => {
      result[offset + i] = row.row
    })
  }
  return result
}

async function read(file: File): Promise<Omit<Ledger, "worker">> {
  if (!file.size) throw new Error("Choose a nonempty CSV file.")
  const { rows, skipped, problems: issues } = validate(await file.text())
  problems = issues
  const csv = [columns.concat("id", "month").join(",")]
  for (const row of rows)
    csv.push(row.map((cell) => '"' + cell.replaceAll('"', '""') + '"').join(","))

  await engine.open([new File([csv.join("\n")], "ledger.csv")])
  const snapshot = engine.getSnapshot()
  if (snapshot.incomplete || snapshot.rowCount !== rows.length)
    throw new Error("Unable to read all rows.")
  const entries: Entry[] = []
  for (let offset = 0; offset < rows.length; offset += 10000) {
    const page = await engine.getRows({}, { offset, limit: 10000 })
    for (const { cells } of page.rows) {
      const id = cells[7]
      entries.push({
        id,
        cells: cells.slice(0, 7),
        cents: cents(cells[4]),
        search: (id + "\n" + cells[1]).toLowerCase(),
      })
    }
  }
  const completed = { column: "status", op: "equals" as const, value: "Completed" }
  const negative = { column: "amount", op: "lt" as const, value: "0" }
  async function totals(groupBy: string, expenses: boolean): Promise<Series> {
    const filters = expenses ? [completed, negative] : [completed]
    const result = await engine.aggregate(
      { groupBy, measures: [{ column: "amount", fn: "sum" }], limit: 100000 },
      { filters },
    )
    return result.groups.map((group) => [group.key, cents(group.values[0]!)])
  }
  const spending: Series = (await totals("category", true)).map(([key, value]) => [key, -value])
  spending.sort((a, b) => (a[1] > b[1] ? -1 : a[1] < b[1] ? 1 : 0))
  const months = await totals("month", false)
  months.sort((a, b) => a[0].localeCompare(b[0]))
  const outgoing = spending.reduce((sum, [, v]) => sum - v, 0n)
  const income = months.reduce((sum, [, v]) => sum + v, 0n) - outgoing
  return {
    snapshot,
    entries,
    defaultOrder: await order(defaultSort),
    spending,
    months,
    outgoing,
    income,
    skipped,
    problemCount: problems.length,
    firstProblems: problems.slice(0, problemPageSize),
  }
}

self.onmessage = async ({ data, ports }: MessageEvent<File | Request>) => {
  const port = ports[0]
  try {
    if (data instanceof File) {
      const ledger = await read(data)
      self.postMessage(ledger, { transfer: [ledger.defaultOrder.buffer] })
    } else if ("page" in data) {
      const start = (data.page - 1) * problemPageSize
      port.postMessage(problems.slice(start, start + problemPageSize))
    } else {
      const sorted = await order(data.sort)
      port.postMessage(sorted, [sorted.buffer])
    }
  } catch (error) {
    if (port) port.postMessage({ error: "Unable to load results." })
    else
      self.postMessage({
        error:
          error instanceof Error && error.message.startsWith("Check the CSV")
            ? error.message
            : "Unable to read this file. Choose a nonempty CSV and try again.",
      })
  } finally {
    port?.close()
  }
}
