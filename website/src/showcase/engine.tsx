import { useMemo, useState } from 'react';
import {
  useChartData,
  useDataGroups,
  useDataHistory,
  useDataSummaries,
  useDataView,
  useDataViewState,
  useSavedView,
  type UseDataSource,
} from '@koiwu/react-hooklink-data/react';
import { Select, StateSwitch, TextField } from '@koiwu/react-hooklink-ui/forms';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import { DataLab } from './Lab';

// format() reads the engine's exact text itself. Number() would round a large figure.
const figure = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

// #region engine-source engine-export
const bytes = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n > 1e3 ? `${(n / 1e3).toFixed(0)} KB` : `${n} B`);
// #endregion

// #region engine-source
function Inspector({ data }: { data: UseDataSource }) {
  const { status, progress, rowCount, columns, files, issues, memory, revision, incomplete } = data.snapshot;

  return (
    <div className="stack">
      <dl className="facts">
        <div><dt>Status</dt><dd>{status}{status === 'opening' ? `, ${Math.round(progress * 100)}%` : ''}</dd></div>
        <div><dt>Rows</dt><dd>{rowCount.toLocaleString()}{incomplete ? ' so far' : ''}</dd></div>
        <div><dt>Files</dt><dd>{files.map((file) => `${file.name} (${bytes(file.size)}, ${file.format})`).join(', ') || 'none'}</dd></div>
        <div><dt>Memory</dt><dd>{bytes(memory.used)} of {bytes(memory.limit)}, peak {bytes(memory.peak)}</dd></div>
        <div><dt>Revision</dt><dd>{revision}</dd></div>
        <div><dt>Problems</dt><dd>{Object.entries(issues.counts).map(([kind, count]) => `${count} ${kind}`).join(', ') || 'none found'}</dd></div>
      </dl>
      <div className="table-wrap" role="region" aria-label="Columns the engine found" tabIndex={0}>
        <table>
          <thead><tr><th scope="col">Column</th><th scope="col">Type</th><th scope="col">Suggestion</th></tr></thead>
          <tbody>
            {columns.map((column) => (
              <tr key={column.key}>
                <th scope="row">{column.key}</th>
                <td>{column.type}</td>
                <td>
                  {column.suggestion ? (
                    <>
                      <span>{column.suggestion.type}, {column.suggestion.reason} </span>
                      <button onClick={() => void data.source?.setColumnType?.(column.key, column.suggestion!.type)}>Apply</button>
                    </>
                  ) : (
                    '–'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
// #endregion

// #region engine-view
function RawRows({ data }: { data: UseDataSource }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('amount');
  const [offset, setOffset] = useState(0);
  const query = useMemo(() => ({ search, sort: [{ column: sort, direction: 'desc' as const }] }), [search, sort]);
  const view = useDataView(data, query, { offset, limit: 6, columns: ['id', 'city', 'category', 'amount'] });

  return (
    <div className="stack">
      <div className="row">
        <TextField label="Search" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setOffset(0); }} />
        <Select label="Sort by (largest first)" options={['amount', 'quantity', 'date', 'unit_price'].map((value) => ({ value, label: value }))} value={sort} onChange={(event) => setSort(event.target.value)} />
      </div>
      <div className="table-wrap" role="region" aria-label="Rows from useDataView" tabIndex={0}>
        <table>
          <thead><tr>{view.columns.map((key) => <th key={key} scope="col">{key}</th>)}</tr></thead>
          <tbody>{view.rows.map((row) => <tr key={row.id}>{row.cells.map((cell, i) => <td key={i}>{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p role="status" className="lnote">
        {view.loading ? 'Reading… ' : ''}{view.total.toLocaleString()} matching rows, showing {offset + 1} to {offset + view.rows.length}.{' '}
        <button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 6))}>Previous</button>{' '}
        <button disabled={offset + 6 >= view.total} onClick={() => setOffset(offset + 6)}>Next</button>
      </p>
    </div>
  );
}
// #endregion

// #region engine-summaries
function Summaries({ data }: { data: UseDataSource }) {
  const [city, setCity] = useState('');
  const query = useMemo(() => (city ? { filters: [{ column: 'city', op: 'equals' as const, value: city }] } : {}), [city]);
  const { stats, loading } = useDataSummaries(data, ['amount', 'quantity', 'rating', 'unit_price'], query, { unique: true });

  return (
    <div className="stack">
      <Select
        label="Only orders from"
        placeholder="All cities"
        options={['Austin', 'Berlin', 'Cairo', 'Lagos', 'Osaka', 'Paris'].map((value) => ({ value, label: value }))}
        value={city}
        onChange={(event) => setCity(event.target.value)}
      />
      <div className="table-wrap" role="region" aria-label="Column statistics" tabIndex={0}>
        <table aria-busy={loading}>
          <thead><tr>{['Column', 'Count', 'Missing', 'Min', 'Max', 'Mean', 'Sum', 'Unique'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>
            {Object.entries(stats ?? {}).map(([key, s]) => (
              <tr key={key}>
                <th scope="row">{key}</th>
                <td>{s.count.toLocaleString()}</td><td>{s.missing}</td><td>{s.min}</td><td>{s.max}</td>
                <td>{s.mean ? figure.format(s.mean as `${number}`) : '–'}</td><td>{s.sum ? figure.format(s.sum as `${number}`) : '–'}</td><td>{s.unique ?? '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
// #endregion

// #region engine-groups
function Groups({ data }: { data: UseDataSource }) {
  const [by, setBy] = useState('category');
  const spec = useMemo(() => ({ groupBy: by, measures: [{ column: 'amount', fn: 'sum' as const }], limit: 12 }), [by]);
  const { groups, truncated, loading } = useDataGroups(data, spec);
  const top = Math.max(1, ...(groups ?? []).map((group) => Number(group.values[0] ?? 0)));

  return (
    <div className="stack">
      <StateSwitch
        label="Group orders by"
        options={['category', 'channel', 'status', 'city'].slice(0, 4).map((value) => ({ value, label: value }))}
        value={by}
        onValueChange={setBy}
      />
      <ul className="bars" aria-busy={loading}>
        {(groups ?? []).map((group) => (
          <li key={group.key}>
            <span>{group.key}</span>
            <meter min={0} max={top} value={Number(group.values[0] ?? 0)} aria-label={`${group.key}: total amount`} />
            <output>${whole.format((group.values[0] ?? '0') as `${number}`)} from {group.count.toLocaleString()} orders</output>
          </li>
        ))}
      </ul>
      {truncated && <p className="lnote">More groups exist than the limit.</p>}
    </div>
  );
}
// #endregion

// #region engine-history
function History({ data }: { data: UseDataSource }) {
  const history = useDataHistory(data);
  const view = useDataView(data, {}, { offset: 0, limit: 5, columns: ['id', 'city', 'quantity'] });

  return (
    <div className="stack">
      <div className="table-wrap" role="region" aria-label="First five rows" tabIndex={0}>
        <table>
          <thead><tr><th scope="col">Order</th><th scope="col">City</th><th scope="col">Quantity</th><th scope="col">Change</th></tr></thead>
          <tbody>
            {view.rows.map((row) => (
              <tr key={row.id}>
                <td>{row.cells[0]}</td><td>{row.cells[1]}</td><td>{row.cells[2]}</td>
                <td>
                  <button
                    disabled={history.busy}
                    onClick={() => void history.apply([{ row: row.row, column: 'quantity', value: String(Number(row.cells[2]) + 1), expected: row.cells[2] }])}
                  >
                    +1
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row">
        <button disabled={!history.canUndo || history.busy} onClick={() => void history.undo()}>Undo</button>
        <button disabled={!history.canRedo || history.busy} onClick={() => void history.redo()}>Redo</button>
        <span role="status" className="lnote">{history.count} edit{history.count === 1 ? '' : 's'} so far. The file on disk is never changed.</span>
      </div>
    </div>
  );
}
// #endregion

// #region engine-saved
function SavedViews({ data }: { data: UseDataSource }) {
  const state = useDataViewState({ pageSize: 6 });
  const saved = useSavedView(state, { key: 'hooklink-docs-orders-view', filterColumns: ['city', 'category', 'status'], search: true });

  return (
    <div className="stack">
      <p className="lnote">Sort, filter or search, then Save. Reload the page and Restore: the view comes back. It is kept in this browser only.</p>
      <div className="row">
        <button onClick={saved.save}>Save this view</button>
        <button onClick={() => saved.restore()} disabled={!saved.saved}>Restore</button>
        <button onClick={saved.clear} disabled={!saved.saved}>Forget it</button>
        <span role="status" className="lnote">{saved.saved ? 'A view is saved.' : 'Nothing saved yet.'}</span>
      </div>
      <DataTable data={data} label="Orders with a saved view" state={state} toolbar={{ search: true, filters: true, columns: false, export: false }} />
    </div>
  );
}
// #endregion

// #region engine-chart-data
function SeriesData({ data }: { data: UseDataSource }) {
  const spec = useMemo(() => ({ kind: 'series' as const, x: 'date', y: 'amount', buckets: 8 }), []);
  const { chart, loading } = useChartData(data, spec);

  return (
    <div className="stack">
      <p className="lnote">Eight time buckets of revenue, computed in the worker. Nothing here draws: you could feed these numbers to any chart library.</p>
      {chart?.kind === 'series' && (
        <div className="table-wrap" role="region" aria-label="Series data" tabIndex={0}>
          <table aria-busy={loading}>
            <thead><tr><th scope="col">Bucket</th><th scope="col">From</th><th scope="col">Revenue</th></tr></thead>
            <tbody>
              {chart.points.map((point, i) => (
                <tr key={i}>
                  <th scope="row">{i + 1}</th>
                  <td>{new Date(point.x).toISOString().slice(0, 10)}</td>
                  <td>{point.y === null ? '–' : Math.round(point.y).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
// #endregion

// #region engine-export
function Export({ data }: { data: UseDataSource }) {
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!data.source?.export) return;
    setBusy(true);
    // The export is a stream: it is built as it is read, so a huge file never sits in memory.
    const stream = data.source.export({ filters: [{ column: 'status', op: 'equals', value: 'Returned' }] }, { format: 'csv', columns: ['id', 'date', 'city', 'amount'] });
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let text = '';
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (text.split('\n').length < 7) text += decoder.decode(value, { stream: true });
    }
    setPreview(`${text.split('\n').slice(0, 6).join('\n')}\n…\n(${bytes(size)} in all)`);
    setBusy(false);
  }

  return (
    <div className="stack">
      <button disabled={busy || data.snapshot.status !== 'ready'} onClick={() => void run()}>{busy ? 'Exporting…' : 'Export returned orders as CSV'}</button>
      <pre aria-live="polite" className="plain">{preview || 'The first lines appear here. The table’s Export button saves a real file.'}</pre>
    </div>
  );
}
// #endregion

export function EngineLab() {
  return (
    <>
      <DataLab id="engine-source" wide title="useDataSource: what the engine knows" hint="The snapshot updates while a file is read. Columns start as text; the engine suggests types and you decide. Press Apply on a suggestion.">
        {(data) => <Inspector data={data} />}
      </DataLab>
      <DataLab id="engine-view" wide title="useDataView: rows on demand" hint="Ask for a window of rows with a query. Only these six are copied out of the worker; the file stays where it is.">
        {(data) => <RawRows data={data} />}
      </DataLab>
      <DataLab id="engine-summaries" wide title="useDataSummaries: statistics for columns" hint="Count, missing values, min, max, mean, sum and distinct values, for the whole file or for a filtered part of it.">
        {(data) => <Summaries data={data} />}
      </DataLab>
      <DataLab id="engine-groups" wide title="useDataGroups: group and total" hint="A group-by with measures, run in the worker. The meter bars are drawn from the result.">
        {(data) => <Groups data={data} />}
      </DataLab>
      <DataLab id="engine-chart-data" wide title="useChartData: numbers for any chart" hint="The charts in the UI package are built on this hook. Use it to draw with your own library.">
        {(data) => <SeriesData data={data} />}
      </DataLab>
      <DataLab id="engine-history" wide title="useDataHistory: edits with undo and redo" hint="Edits are patches kept by the engine, checked against the value you expected, and never written to the file.">
        {(data) => <History data={data} />}
      </DataLab>
      <DataLab id="engine-saved" wide title="useSavedView: remember a view" hint="Sort, filters, search and page size are saved under a key, and restored on request or automatically.">
        {(data) => <SavedViews data={data} />}
      </DataLab>
      <DataLab id="engine-export" wide title="Exporting a filtered view as a stream" hint="Rows are written as they are read. Here the stream is read into a preview instead of a file.">
        {(data) => <Export data={data} />}
      </DataLab>
    </>
  );
}
