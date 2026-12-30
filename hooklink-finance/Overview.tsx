import { useMemo, useState } from "react"
import { BarChart } from "@koiwu/react-hooklink-ui/charts"
import "@koiwu/react-hooklink-ui/charts.css"
import { useDataSource } from "@koiwu/react-hooklink-data/react"
import { createInlineSource } from "@koiwu/react-hooklink-data/engine"
import { money, type Ledger, type Series } from "./ledger"

type Choose = (category: string) => void
const magnitude = (n: bigint) => (n < 0n ? -n : n)
function peak(series: Series) {
  return series.reduce((max, [, n]) => (magnitude(n) > max ? magnitude(n) : max), 1n)
}

// BarChart converts measures to Number and uses those values for its accessible text.
// Keep exact dollar labels outside the plot until it supports separate display values
// and a minimum visible width for nonzero signed amounts.
// Stacked bars start negative segments at zero and extend right. Use separate
// measures without stacking so losses end at zero and gains start there.
function Monthly({ series }: { series: Series }) {
  const file = useMemo(() => {
    const max = peak(series)
    const rows = series.map(([month, value]) => {
      const scaled = (magnitude(value) * 10000n) / max
      // Keep tiny bars at least one pixel wide even on the narrowest plot.
      const length = value !== 0n && scaled < 200n ? 200n : scaled
      return value < 0n ? month + ",0,-" + length : month + "," + length + ",0"
    })
    return new File(["Month,Gain,Loss\n" + rows.join("\n")], "plot.csv")
  }, [series])
  const data = useDataSource([file], {
    create: createInlineSource,
    columns: { Gain: "integer", Loss: "integer" },
  })
  return (
    <div className="monthly" role="region" aria-label="Net by month" tabIndex={0}>
      <ul role="list" aria-label="Net by month">
        {series.map(([month, amount]) => (
          <li key={month}>
            <span>{month}</span>
            <strong className={amount < 0n ? "loss" : ""}>{money(amount)}</strong>
          </li>
        ))}
      </ul>
      <div className="plot" inert aria-hidden="true">
        <BarChart
          label="Net by month"
          data={data}
          groupBy="Month"
          sort="key"
          limit={series.length}
          measures={[
            { column: "Gain", fn: "sum" },
            { column: "Loss", fn: "sum" },
          ]}
        />
      </div>
    </div>
  )
}

function barWidth(amount: bigint, max: bigint) {
  const hundredths = (amount * 10000n) / max
  return hundredths / 100n + "." + String(hundredths % 100n).padStart(2, "0") + "%"
}

function Chart({ title, series, choose }: { title: string; series: Series; choose?: Choose }) {
  const [table, setTable] = useState(false)
  const max = peak(series)
  return (
    <section className="panel chart">
      <div className="chartTitle">
        <h2>{title}</h2>
        <button onClick={() => setTable(!table)}>
          View {title} as {table ? "chart" : "table"}
        </button>
      </div>
      {table ? (
        <table aria-label={title}>
          <thead>
            <tr>
              <th>{choose ? "Category" : "Month"}</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {series.map(([key, amount]) => (
              <tr key={key}>
                <td>{choose ? <button onClick={() => choose(key)}>{key}</button> : key}</td>
                <td>{money(amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : !series.length ? (
        <p>No completed {choose ? "expenses" : "transactions"}</p>
      ) : choose ? (
        <div className="spending">
          {series.map(([key, amount]) => (
            <div key={key} className="spendRow">
              <button onClick={() => choose(key)}>{key}</button>
              <strong>{money(amount)}</strong>
              <span className="track">
                <span style={{ width: barWidth(amount, max) }} />
              </span>
            </div>
          ))}
        </div>
      ) : (
        <Monthly series={series} />
      )}
    </section>
  )
}

export default function Overview({ ledger, choose }: { ledger: Ledger; choose: Choose }) {
  const figures = [
    ["Money in", money(ledger.income), "↙"],
    ["Money out", money(ledger.outgoing), "↗"],
    ["Net", money(ledger.income + ledger.outgoing), "＝"],
    ["Transactions", ledger.entries.length.toLocaleString("en-US"), "≡"],
  ]
  return (
    <>
      <div className="figures">
        {figures.map(([name, value, symbol]) => (
          <div className="panel figure" key={name} role="group" aria-label={name}>
            <span>
              <i aria-hidden="true">{symbol}</i>
              {name}
            </span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="charts">
        <Chart title="Money out by category" series={ledger.spending} choose={choose} />
        <Chart title="Net by month" series={ledger.months} />
      </div>
    </>
  )
}
