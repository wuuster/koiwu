import { useURLState } from '@koiwu/react-hooklink';
import './showcase/evals.css';

const metrics = [
  ['size', 'Bundle size', '137.6 kB', 'Gzipped JS + CSS', 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'],
  ['lines', 'Lines of code', '891', 'Nonblank lines', 'M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18'],
  ['cost', 'Agent cost', '$1.16', 'Entire build', 'M3 6l7 7 4-4 7 8M14 17h7v-7'],
  ['time', 'Time to build', '7m 05s', 'Agent time', 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0'],
  ['pass', 'App checks', '45 / 45', 'Checks passed', 'M5 12l4 4L20 5M21 12a9 9 0 1 1-8-9'],
] as const;

export function useEvalMetric() {
  const [choice, setChoice] = useURLState('metric', 'cost');
  return [metrics.find(([id]) => id === choice)?.[0] ?? 'cost', setChoice] as const;
}

export function EvalSummary() {
  const [metric, setMetric] = useEvalMetric();
  return <>
    <div className="eval-summary" role="group" aria-label="Choose a metric to explore">
      {metrics.map(([id, label, value, detail, path]) => <button key={id} type="button"
        aria-pressed={metric === id} onClick={() => setMetric(id)}>
        <span><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>{label}</span>
        <strong>{value}</strong>{detail}
      </button>)}
    </div>
    <p className="eval-help">These five numbers describe one app. Choose size or lines for a breakdown, or cost, time or checks to compare the 18 tasks.</p>
  </>;
}

export function EvalDownloads() {
  return <section id="downloads" aria-label="Downloads" className="eval-files">
    <a download href={import.meta.env.BASE_URL + 'downloads/hooklink-17-exercises.zip'}>
      <strong>Try the 18 tasks</strong>Hooklink 1.6 starter, prompts and checks
    </a>
    <a download href={import.meta.env.BASE_URL + 'downloads/hooklink-17-results.zip'}>
      <strong>Explore the results</strong>App measurements and task results
    </a>
    <a download href={import.meta.env.BASE_URL + 'downloads/hooklink-against-ordinary-libraries.md'}>
      <strong>Read the comparison</strong>Method, results and revised checks
    </a>
  </section>;
}
