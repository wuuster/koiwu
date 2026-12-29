import { useMemo, useState } from "react"
import { BarChart } from "@koiwu/react-hooklink-ui/charts"
import "@koiwu/react-hooklink-ui/charts.css"
import { useDataSource } from "@koiwu/react-hooklink-data/react"
import { createInlineSource } from "@koiwu/react-hooklink-data/engine"
import { money, type Ledger, type Series } from "./ledger"

type Choose = (category: string) => void
const magnitude = (n: bigint) => n < 0n ? -n : n
function peak(series: Series) {
  return series.reduce((max, [,n]) => magnitude(n) > max ? magnitude(n) : max, 1n)
}

// The chart receives signed percentages of the largest absolute monthly net.
function Monthly({series}: {series: Series}) {
  const file = useMemo(() => {
    const max = peak(series)
    const rows = series.map(([month, value]) => month + "," + (value * 100n / max))
    return new File(["Month,Relative\n" + rows.join("\n")], "relative.csv")
  }, [series])
  const data = useDataSource([file], {create: createInlineSource, columns: {Relative: "integer"}})
  return <div className="monthly">
    <BarChart label="Monthly net relative to peak" data={data} groupBy="Month" sort="key"
      limit={series.length} measures={[{column: "Relative", fn: "sum", label: "% of peak"}]}/>
    <p>100% of peak = {money(peak(series))}</p>
  </div>
}

function barWidth(amount: bigint, max: bigint) {
  const hundredths = amount * 10000n / max
  return (hundredths / 100n) + "." + String(hundredths % 100n).padStart(2, "0") + "%"
}

function Chart({title, series, choose}: {title: string; series: Series; choose?: Choose}) {
  const [table, setTable] = useState(false)
  const max = peak(series)
  return <section className="panel chart">
    <div className="chartTitle"><h2>{title}</h2>
      <button onClick={() => setTable(!table)}>
        View {title} as {table ? "chart" : "table"}
      </button>
    </div>
    {table ? <table aria-label={title}>
      <thead><tr><th>{choose ? "Category" : "Month"}</th><th>Amount</th></tr></thead>
      <tbody>{series.map(([key, amount]) => <tr key={key}>
        <td>{choose ? <button onClick={() => choose(key)}>{key}</button> : key}</td>
        <td>{money(amount)}</td>
      </tr>)}</tbody>
    </table> : !series.length ? <p>No completed {choose ? "expenses" : "transactions"}</p> :
      choose ? <div className="spending">{series.map(([key, amount]) =>
        <div key={key} className="spendRow">
          <button onClick={() => choose(key)}>{key}</button>
          <strong>{money(amount)}</strong>
          <span className="track"><span style={{width: barWidth(amount, max)}}/></span>
        </div>)}</div> : <Monthly series={series}/>}
  </section>
}

export default function Overview({ledger, choose}: {ledger: Ledger; choose: Choose}) {
  const figures = [
    ["Money in", money(ledger.income), "↙"],
    ["Money out", money(ledger.outgoing), "↗"],
    ["Net", money(ledger.income + ledger.outgoing), "＝"],
    ["Transactions", ledger.entries.length.toLocaleString("en-US"), "≡"]
  ]
  return <>
    <div className="figures">{figures.map(([name, value, symbol]) =>
      <div className="panel figure" key={name} role="group" aria-label={name}>
        <span><i aria-hidden="true">{symbol}</i>{name}</span><strong>{value}</strong>
      </div>)}</div>
    <div className="charts">
      <Chart title="Money out by category" series={ledger.spending} choose={choose}/>
      <Chart title="Net by month" series={ledger.months} />
    </div>
  </>
}
