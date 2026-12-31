<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Charts

## Charts

Eight charts, a stat card and a shared view that links them to the table. They are a separate import
(`@koiwu/react-hooklink-ui/charts`, with `charts.css`), so a page without charts does not carry them. They are drawn as
SVG from numbers the engine in [`@koiwu/react-hooklink-data`](../../react-hooklink-data/AGENTS.md) has already reduced in
its worker, so a chart of a 100 MB file is as light as a chart of a small one.

```tsx
import { useDataSource, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { BarChart, Histogram, LineChart, StatCard } from '@koiwu/react-hooklink-ui/charts';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';
import '@koiwu/react-hooklink-ui/charts.css';

export function Sales({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: 'number', day: 'date' } });
  const state = useDataViewState({ pageSize: 25 });
  return (
    <>
      <StatCard data={data} state={state} column="amount" title="Revenue" />
      <BarChart data={data} state={state} label="Revenue by city" groupBy="city" measures={[{ column: 'amount', fn: 'sum' }]} />
      <LineChart data={data} state={state} label="Revenue by day" x="day" y="amount" />
      <Histogram data={data} state={state} label="Order sizes" column="amount" />
      <DataTable data={data} state={state} label="Orders" />
    </>
  );
}
```

| Chart | For | Choosing filters the shared view by |
|---|---|---|
| `BarChart` | one bar per value of a column: a count, sum, mean, minimum or maximum; grouped or `stacked` | the value (click, or Enter on the focused bar; Shift or Ctrl adds more) |
| `DonutChart` | shares of a whole; the smallest are put together as "Other" | the value |
| `LineChart`, `AreaChart` | one to eight series over a date, time or number | a range of x |
| `Histogram` | how many rows fall in each bin | a bin (exactly the rows it counted), or a range of values |
| `ScatterChart` | one dot per row, up to a limit | a range of x |
| `CandlestickChart` | open, high, low, close and volume per minute, hour, day, week, month or year, in the time zone you name | a range of time |
| `Sparkline`, `StatCard` | a small trend; one exact number | (display only) |

**Linked views.** Give charts and the table the same `useDataViewState`. Choosing something in a chart adds a filter to
that state, and every other chart and the table follow. A chart applies every filter except the ones on the column it
lets you choose, so a bar chart you have filtered to one city still shows all the cities and you can change your mind.
Only a person's action changes the shared view; hovering, and the crosshair, change only what is drawn.

**Big data is reduced without losing the extremes.** A line over a million rows is cut into slices along x; each keeps
its first and last point and its lowest and highest value, in x order, so a spike is never averaged away. A slice with
no value is a gap, not a zero. The tooltip and the screen-reader text say which range, and how many rows, a point stands
for. A scatter past its limit shows an even sample that keeps the extremes of both axes, and says "Showing 1,999 of
872,000 points". Candlesticks are made from rows in time order (open is the earliest row's open, close the latest row's
close); a period with no rows is a gap, and a row whose high is below its low is left out and counted.

**Sums are written from the engine's exact text.** `BarChart`, `DonutChart` and `StatCard` write a decimal column's
sums from that text, never through a floating-point number, in the card, tooltips, screen-reader words and data table.
By default at most six decimal places are shown, and the donut's centre is a short form such as `1.2M`. `format` is
given every digit and writes them your way, from the exact text and the column:
`format={(value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value as unknown as number)}`
(current browsers read the string digit for digit). Counts are not passed to it. A bar chart's axis labels are rounded
steps, which reach `format` too when no measure is a count. Line, histogram, scatter and candle
charts are drawn and written from numbers, which hold about sixteen digits.

A stacked `BarChart` adds values below zero leftward from zero and the others rightward, and any value that is not zero
gets a bar wide enough to see.

**Fitting the data table to your page.** `tableLabel` names it (default: the label and ": data"), `hideRowCounts` drops
the "Rows" column of a bar chart, and `onChoose` on a bar or donut makes the first column buttons that choose the value,
as a press on its bar does.

**Every chart has "View <chart> as table"** (a real `<table>` with the same numbers, scrollable by keyboard). Points can be
reached with the arrow keys, Home, End and Page Up/Down and are read aloud; a range is chosen by clicking its two ends, or by typing the two ends in the "From" and "To" fields under the chart. The series colours are
`--hl-chart-1` to `--hl-chart-8`, a set checked for colour-blind readers on light and dark surfaces; marks also differ in
outline, a falling candle is hollow, and a legend names every series, so colour is never the only cue. In forced colors
the marks use the system colours.

What the charts do not do: no second value axis (draw two charts), no zoom by drag (choose a range instead), no
animation, no live data feed, and no more than eight series in one chart. `useChartData`, `useChartDataSet`,
`useDataGroups` and `useDataSummaries` in the data package give you the same reduced numbers to draw with something else.

Every prop and return value: [api.md](api.md).
