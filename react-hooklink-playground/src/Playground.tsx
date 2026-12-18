import { useDataSource, useDataSummaries, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { BarChart, Histogram, LineChart, StatCard } from '@koiwu/react-hooklink-ui/charts';
import { FileDrop } from '@koiwu/react-hooklink-ui/forms';
import { DataFilters, DataTable } from '@koiwu/react-hooklink-ui/table';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Column, ColumnType, DataSource } from '@koiwu/react-hooklink-data';
import { buildSource, sampleCsv, suggest } from './sources';

const TYPES: ColumnType[] = ['text', 'number', 'integer', 'decimal', 'boolean', 'date'];

/** Applies each suggestion the engine made, one column at a time. */
async function applySuggestions(source: DataSource | null, columns: readonly Column[]) {
  for (const column of columns) {
    if (column.suggestion && column.suggestion.type !== column.type) await source?.setColumnType?.(column.key, column.suggestion.scale === undefined ? column.suggestion.type : { type: column.suggestion.type, scale: column.suggestion.scale });
  }
}

const MB = 1024 * 1024;

/** Drop files, get an editable table, linked charts and a way out with the code. Files are read here and go nowhere else. */
export function Playground() {
  const [files, setFiles] = useState<File[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [readyMs, setReadyMs] = useState<number | null>(null);
  const [showSource, setShowSource] = useState(false);
  const data = useDataSource(files, { columns: {} });
  const state = useDataViewState({ pageSize: 25 });
  const ready = data.snapshot.status === 'ready';
  const summaries = useDataSummaries(data, undefined, {}, { unique: true });
  const picks = useMemo(() => (ready ? suggest(data.snapshot.columns, summaries.stats) : null), [ready, data.snapshot.columns, summaries.stats]);
  const noted = useRef(0);

  useEffect(() => {
    if (ready && startedAt && noted.current !== startedAt) {
      noted.current = startedAt;
      // The time a person waited is read when the source reports it is ready, which is an event outside React.
      setReadyMs(Math.round(performance.now() - startedAt));
    }
  }, [ready, startedAt]);

  const choose = (next: File[]) => {
    setFiles(next);
    setReadyMs(null);
    setStartedAt(next.length ? performance.now() : 0);
    state.reset();
  };
  const bytes = files.reduce((sum, file) => sum + file.size, 0);
  const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
  const { memory } = data.snapshot;
  const source = useMemo(() => buildSource(data.snapshot.columns, picks), [data.snapshot.columns, picks]);

  return (
    <div className="playground">
      <h1>Data Playground</h1>
      <p>Drop CSV, TSV, JSON or NDJSON files of any size. They are read in a worker in this page and are never uploaded; this page has no analytics, so nothing about them is recorded anywhere.</p>
      <FileDrop label="Files" multiple files={files} onFilesChange={choose} accept=".csv,.tsv,.json,.ndjson,.jsonl,text/csv" hint="Several files are shown one after another as one table." />
      <button type="button" onClick={() => choose([new File([sampleCsv(5000)], 'sample-orders.csv', { type: 'text/csv' })])}>
        Try a sample of 5,000 rows
      </button>

      {files.length > 0 && (
        <>
          <section aria-labelledby="perf" className="perf">
            <h2 id="perf">This session</h2>
            <dl>
              <div><dt>File size</dt><dd>{(bytes / MB).toFixed(1)} MB</dd></div>
              <div><dt>Rows</dt><dd>{data.snapshot.rowCount.toLocaleString('en-US')}</dd></div>
              <div><dt>Until ready</dt><dd>{readyMs === null ? 'reading…' : `${(readyMs / 1000).toFixed(2)} s`}</dd></div>
              <div><dt>Engine memory</dt><dd>{(memory.used / MB).toFixed(0)} MB of {(memory.limit / MB).toFixed(0)} MB budget</dd></div>
              <div><dt>Page JavaScript heap</dt><dd>{heap === undefined ? 'not reported by this browser' : `${(heap / MB).toFixed(0)} MB (estimate)`}</dd></div>
            </dl>
          </section>

          {ready && (
            <section aria-labelledby="types">
              <h2 id="types">Column types</h2>
              <p>Every column starts as text. The engine looked at the first rows and suggests a type for some; nothing changes until you choose it.</p>
              <button type="button" onClick={() => void applySuggestions(data.source, data.snapshot.columns)} disabled={!data.snapshot.columns.some((c) => c.suggestion && c.suggestion.type !== c.type)}>
                Use every suggestion
              </button>
              <ul className="types">
                {data.snapshot.columns.map((column) => (
                  <li key={column.key}>
                    <label>
                      {column.header}
                      <select value={column.type} onChange={(event) => void data.source?.setColumnType?.(column.key, event.target.value as ColumnType)}>
                        {TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </label>
                    {column.suggestion && column.suggestion.type !== column.type && <span> suggested: {column.suggestion.type} ({column.suggestion.reason})</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {ready && picks && (
            <section aria-labelledby="charts" className="charts">
              <h2 id="charts">Suggested charts</h2>
              <p>These are suggestions from the columns' types. They only read your data; nothing is changed.</p>
              <div className="cards">
                <StatCard data={data} state={state} column={picks.number ?? data.snapshot.columns[0]!.key} fn={picks.number ? 'sum' : 'count'} title={picks.number ? `Total ${picks.number}` : 'Rows'} />
              </div>
              {picks.category && <BarChart data={data} state={state} label={`Rows by ${picks.category}`} groupBy={picks.category} />}
              {picks.number && <Histogram data={data} state={state} label={`Distribution of ${picks.number}`} column={picks.number} />}
              {picks.date && picks.number && <LineChart data={data} state={state} label={`${picks.number} over ${picks.date}`} x={picks.date} y={picks.number} />}
            </section>
          )}

          <section aria-labelledby="table">
            <h2 id="table">Table</h2>
            <DataFilters data={data} state={state} />
            <DataTable data={data} state={state} label="Your data" editable selectable />
          </section>

          <section aria-labelledby="source">
            <h2 id="source">Code</h2>
            <button type="button" aria-expanded={showSource} aria-controls="source-code" onClick={() => setShowSource(!showSource)}>
              {showSource ? 'Hide source' : 'View source'}
            </button>
            {showSource && (
              <pre id="source-code" dir="ltr" tabIndex={0}>
                {source}
              </pre>
            )}
          </section>
        </>
      )}
    </div>
  );
}
