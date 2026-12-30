import type { Snapshot, SortSpec } from "@koiwu/react-hooklink-data"

export const header = "id,date,description,category,status,amount,account"
export const categories = ["Salary", "Rent", "Utilities", "Travel", "Supplies", "Transfer"]
export const statuses = ["Pending", "Completed", "Failed"]
export const columns = [
  "date",
  "description",
  "category",
  "status",
  "amount",
  "account",
  "actions",
]
export type Problem = { line: number; field: string; problem: string }
export type Entry = { id: string; cells: string[]; cents: bigint; search: string }
export type Series = [string, bigint][]
export type Ledger = {
  snapshot: Snapshot
  entries: Entry[]
  worker: Worker
  defaultOrder: Uint32Array
  income: bigint
  outgoing: bigint
  spending: Series
  months: Series
  skipped: number
  problemCount: number
  firstProblems: Problem[]
}

export const problemPageSize = 50
export const defaultSort: SortSpec = { column: "date", direction: "desc" }
export type Request = { page: number } | { sort: SortSpec }

// A separate reply port keeps overlapping requests independent.
export function request<T>(worker: Worker, message: Request, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const { port1, port2 } = new MessageChannel()
    signal.addEventListener("abort", () => port1.close(), { once: true })
    port1.onmessage = ({ data }) => {
      port1.close()
      if (data.error) reject(new Error(data.error))
      else resolve(data)
    }
    worker.postMessage(message, [port2])
  })
}

export function cents(amount: string) {
  const [whole, fraction = ""] = amount.split(".")
  return BigInt(whole + fraction.padEnd(2, "0"))
}

export function money(value: bigint) {
  const magnitude = value < 0n ? -value : value
  const dollars = (magnitude / 100n).toLocaleString("en-US")
  return (value < 0n ? "-$" : "$") + dollars + "." + String(magnitude % 100n).padStart(2, "0")
}

export function sample() {
  const lines = [header]
  const descriptions = [
    "Monthly payroll",
    "Office lease",
    "Electricity",
    "Rail tickets",
    "Printer supplies",
    "Savings transfer",
  ]
  for (let i = 0; i < 1200; i++) {
    const category = i % 6
    const month = String(1 + Math.floor(i / 100)).padStart(2, "0")
    const day = String(1 + (i % 28)).padStart(2, "0")
    const dollars = [8200n, -2400n, -140n, -480n, -65n, -1100n][category] - BigInt(i % 47)
    const status = i % 19 === 0 ? "Failed" : i % 11 === 0 ? "Pending" : "Completed"
    lines.push(
      [
        "T-" + String(i + 1).padStart(4, "0"),
        "2026-" + month + "-" + day,
        descriptions[category],
        categories[category],
        status,
        dollars + ".40",
        "4001123" + (4567 + (i % 3)),
      ].join(","),
    )
  }
  return new File([lines.join("\n")], "sample.csv")
}
