import { useEffect, useRef, useState } from 'react';
import { createDataSource } from '@koiwu/react-hooklink-data';
import { makeOrders, orderColumns, sampleSizes } from './showcase/sample';

type Source = ReturnType<typeof createDataSource>;
function ready(source: Source, signal: AbortSignal) {
  return new Promise<void>((resolve,reject) => {
    function stop() { unsubscribe(); signal.removeEventListener('abort', abort); }
    function abort() { stop(); reject(new Error('Cancelled')); }
    function check() {
      const snap = source.getSnapshot();
      if (snap.status === 'ready') { stop(); resolve(); }
      if (snap.status === 'error') { stop(); reject(snap.error); }
    }
    const unsubscribe = source.subscribe(check);
    signal.addEventListener('abort', abort);
    check();
  });
}

export default function Benchmarks() {
  const [rows,setRows] = useState<number>(5000);
  const [message,setMessage] = useState('');
  const running = useRef<AbortController | null>(null);
  const [busy,setBusy] = useState(false);
  useEffect(() => () => running.current?.abort(), []);
  async function run() {
    const controller = new AbortController();
    const {signal} = controller;
    running.current = controller;
    setBusy(true);
    setMessage('Preparing the sample…');
    let source: Source | undefined;
    try {
      const file = await makeOrders(rows,'csv',signal);
      if (signal.aborted) return;
      setMessage('Opening and sorting…');
      const start = performance.now();
      source = createDataSource([file], {columns:orderColumns});
      await ready(source,signal);
      const opened = performance.now();
      await source.getRows({sort:[{column:'amount', direction:'desc'}]}, {offset:0,limit:50}, {signal});
      const end = performance.now();
      if (!signal.aborted) setMessage(`${source.getSnapshot().rowCount.toLocaleString()} rows · ${(file.size/1e6).toFixed(2)} MB · Open ${(opened-start).toFixed(1)} ms · Sort and return 50 rows ${(end-opened).toFixed(1)} ms`);
    } catch(e) {
      if (!signal.aborted) setMessage(e instanceof Error ? e.message : 'Could not run this sample.');
    } finally {
      source?.dispose();
      if (running.current === controller) { running.current = null; setBusy(false); }
    }
  }
  return <div className="bench">
    <div>
      <label>Sample size <select disabled={busy} value={rows} onChange={e => {setRows(+e.target.value);setMessage('');}}>
        {sampleSizes.map(s => <option key={s.value} value={s.rows}>{s.label}</option>)}
      </select></label>
      {busy ? <button onClick={() => {running.current?.abort();setMessage('Cancelled.');}}>Cancel</button> : <button onClick={run}>Run benchmark</button>}
    </div>
    <p role="status">{message || 'Ready to run locally.'}</p>
  </div>;
}
