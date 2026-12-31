/** The words a chart says. Pass `labels` to replace any of them (a translation, say). */
export interface ChartLabels {
  /** The button that swaps a chart for its table and back. A function is given the chart's label, so that two charts on a page have two names. */
  viewAsTable: string | ((chart: string) => string);
  viewAsChart: string | ((chart: string) => string);
  loading: string;
  empty: string;
  error: string;
  /** "Showing 2,000 of 872,000 points." */
  sampled: (shown: number, rows: number) => string;
  /** "3 groups are not shown." */
  /** @deprecated No chart is told how many groups were left out: set `partial`. */
  truncated: (hidden: number) => string;
  /** Optional, so that a full set of labels written for an earlier version still compiles. */
  partial?: string;
  tableLimited: (shown: number, total: number) => string;
  instructions: string;
  rangeLegend: (column: string) => string;
  rangeFrom: string;
  rangeTo: string;
  apply: string;
  clear: string;
  rangeSet: (from: string, to: string) => string;
  rangeCleared: string;
  rangeStart: (value: string) => string;
  selected: (names: string) => string;
  cleared: string;
  other: string;
  missingValues: (n: number) => string;
  invalidRows: (n: number) => string;
  skippedRows: (n: number) => string;
}

export const defaultChartLabels: ChartLabels = {
  viewAsTable: (chart) => `View ${chart} as table`,
  viewAsChart: (chart) => `View ${chart} as chart`,
  loading: 'Loading the chart…',
  empty: 'There is nothing to chart.',
  error: 'The chart could not be drawn.',
  sampled: (shown, rows) => `Showing ${shown.toLocaleString('en-US')} of ${rows.toLocaleString('en-US')} points.`,
  truncated: (hidden) => `${hidden.toLocaleString('en-US')} ${hidden === 1 ? 'group is' : 'groups are'} not shown.`,
  partial: 'Other groups are not shown.',
  tableLimited: (shown, total) => `Showing the first ${shown.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} rows.`,
  instructions: 'Use the left and right arrow keys to move between points, Enter to choose one, Escape to leave.',
  rangeLegend: (column) => `Choose a range of ${column}`,
  rangeFrom: 'From',
  rangeTo: 'To',
  apply: 'Apply',
  clear: 'Clear',
  rangeSet: (from, to) => `Showing ${from} to ${to}`,
  rangeCleared: 'Range cleared',
  rangeStart: (value) => `Range starts at ${value}. Choose where it ends.`,
  selected: (names) => `Showing ${names}`,
  cleared: 'Selection cleared',
  other: 'Other',
  missingValues: (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'row has' : 'rows have'} no value and ${n === 1 ? 'is' : 'are'} not drawn.`,
  invalidRows: (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'record was' : 'records were'} left out because the high is below the low.`,
  skippedRows: (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'row' : 'rows'} without a usable value left out.`,
};
