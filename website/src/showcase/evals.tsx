import { useMemo } from 'react';
import { useURLState } from '@koiwu/react-hooklink';
import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { StateSwitch } from '@koiwu/react-hooklink-ui/forms';
import { BarChart } from '@koiwu/react-hooklink-ui/charts';
import { useEvalMetric } from '../EvalResults';
import summary from './evals.csv?raw';
import followup from './followup.csv?raw';

const studies = [{ value: 'libraries', label: 'Libraries' }, { value: 'versions', label: 'Versions' }];
const size = 'area,bytes\nJavaScript,130017\nCSS,7604';
const lines = 'area,lines\nTSX,516\nTypeScript,300\nCSS,75';
const details = {
  size: ['App download', 'Gzipped size in kB', 'All JavaScript bundles, including the worker, total 130,017 bytes. CSS adds 7,604 bytes. Actual transfers depend on server compression and caching.'],
  lines: ['App source', 'Nonblank lines', 'The app used 516 lines of TSX, 300 of TypeScript and 75 of CSS. Dependency code is excluded.'],
  cost: ['Cost per task attempt', 'Average cost in US cents', 'Across 54 attempts each, Hooklink averaged 13.6¢, Hooklink with the docs server 13.0¢ and the other libraries 17.6¢.'],
  time: ['Time per task attempt', 'Average agent time in seconds', 'Across 54 attempts each, Hooklink averaged 25.6s, Hooklink with the docs server 25.8s and the other libraries 48.1s. The average includes a few long runs: the median task took 23.8s, 22.9s and 25.3s.'],
  pass: ['Task accuracy', 'Share of attempts passing all checks', 'Hooklink passed 52 of 54 attempts. Hooklink with the docs server and the other libraries each passed all 54.'],
} as const;

type Metric = keyof typeof details;
function ResultsChart({ metric, versions }: { metric: Metric; versions: boolean }) {
  const app = metric === 'size' || metric === 'lines';
  const csv = metric === 'size' ? size : metric === 'lines' ? lines : versions ? summary : followup;
  const files = useMemo(() => [new File([csv], 'results.csv', { type: 'text/csv' })], [csv]);
  const series: [string, string][] = app ? [[metric === 'size' ? 'bytes' : 'lines', 'Hooklink app']] :
    versions ? [[metric + '16', '1.6'], [metric + '17', '1.7 preview']] :
      [[metric + 'HL', 'Hooklink'], [metric + 'MCP', 'Hooklink + docs server'], [metric + 'Other', 'Other libraries']];
  const measures = series.map(([column, label]) => ({ column, fn: 'mean' as const, label }));
  const columns = Object.fromEntries(measures.map(({ column }) => [column,
    { type: 'decimal' as const, scale: metric === 'cost' ? 8 : metric === 'time' ? 6 : 0 }]));
  const data = useDataSource(files, { columns });
  if (data.snapshot.status === 'error') return <p role="alert">Chart unavailable. Download the results below.</p>;
  return <BarChart data={data} label={details[metric][1]} groupBy="area" measures={measures} sort="none" hideRowCounts
    format={v => {
      const n = Number(v);
      if (metric === 'size') return (n / 1000).toFixed(1) + ' kB';
      if (metric === 'cost') return (n * 100).toFixed(1) + '¢';
      if (metric === 'time') return n.toFixed(1) + 's';
      return metric === 'pass' ? Math.round(n) + '%' : String(n);
    }} />;
}

export function EvalsPage() {
  const [metric] = useEvalMetric();
  const [study, setStudy] = useURLState('study', 'libraries');
  const canCompare = metric === 'time' || metric === 'cost';
  const versions = canCompare && study === 'versions';
  const app = metric === 'size' || metric === 'lines';
  const note = versions ? metric === 'time'
    ? 'Data tasks took 5.3 seconds less, but the chart task took 12.4 seconds longer. Overall, there was no clear change.'
    : 'Cost per pass fell 15.3% across all tasks. Data tasks saw the biggest drop, from 24.6¢ to 18.6¢ on average.'
    : details[metric][2];

  return (
    <div className="lib eval-chart">
      <div className="eval-heading">
        <div><strong>{details[metric][0]}</strong>
          <div className="eval-context">{app ? 'One Hooklink 1.7 build' : versions ? 'Complete · 54 attempts per version' : 'Complete · 54 attempts per setup'}</div>
        </div>
        {canCompare && <StateSwitch label="Compare" options={studies} value={versions ? 'versions' : 'libraries'} onValueChange={setStudy} />}
      </div>
      <ResultsChart key={metric + String(versions)} metric={metric} versions={versions} />
      <div className="eval-note" aria-live="polite">{note}</div>
    </div>
  );
}
