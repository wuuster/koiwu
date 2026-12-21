import { memo, useEffect, useRef, useState } from 'react';
import { createSelectableContext, useObjectState } from '@koiwu/react-hooklink';
import { Link } from './router';
import { Icon } from './Controls';

type State = { user: string; count: number };
const [Provider, useSlice] = createSelectableContext<State>('Homepage');
const Reading = memo(function Reading({ field }: { field: keyof State }) {
  const value = useSlice(s => s[field]);
  const counter = useRef<HTMLSpanElement>(null);
  const commits = useRef(0);
  useEffect(() => {
    const el = counter.current!;
    commits.current++;
    el.textContent = commits.current === 1 ? '1 render' : commits.current + ' renders';
    if (commits.current > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.parentElement?.animate([{ background: 'var(--highlight)' }, { background: 'transparent' }], {duration: 650});
    }
  });
  return <div className="reading">
    <span className="read-name">{field}</span><b>{value}</b>
    <small><span ref={counter}>1 render</span></small>
  </div>;
});

function Selection() {
  const [state, update] = useObjectState<State>({ user: 'Koi', count: 0 });
  return (
    <Provider value={state}>
      <div className="readings" aria-live="polite">
        <Reading field="user" />
        <Reading field="count" />
      </div>
      <div className="change">
        <button onClick={() => update(s => ({ user: s.user === 'Koi' ? 'Lofa' : 'Koi' }))}>Switch user</button>
        <button onClick={() => update(s => ({ count: s.count + 1 }))}><Icon id="plus" /> Add one</button>
      </div>
    </Provider>
  );
}

export function Explore() {
  const [run, setRun] = useState(0);
  return (
    <section className="spotlight" aria-label="Selective rendering example">
      <div className="spot-top">
        <Link to="createSelectableContext"><i/>createSelectableContext<Icon id="arrow" /></Link>
        <button className="reset" title="Reset render counts" aria-label="Reset render counts" onClick={() => setRun(run + 1)}><Icon id="reset"/></button>
      </div>
      <p>Change one value. Only the component reading it renders again.</p>
      <Selection key={run}/>
    </section>
  );
}
