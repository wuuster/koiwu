import { Fragment, type ReactNode } from 'react';
import type { ComponentName } from './components';
import type { HookName } from './catalog';
import { Icon } from './Controls';
import { compatibility, mistakes } from './facts';
import { Inline } from './Inline';
import { Link } from './router';

type Reference = HookName | ComponentName;
interface ReferenceProps {
  category: ReactNode;
  name: Reference;
  kind: 'function' | 'component' | 'class';
  demo: ReactNode;
  when: string;
  since?: string;
  notes: readonly string[];
  related: readonly Reference[];
  api: ReactNode;
  previous: Reference;
  next: Reference;
}

export function ReferencePage({ category, name, kind, demo, when, since, notes, related, api, previous, next }: ReferenceProps) {
  const identifier = name.split(/(?=[A-Z][a-z])/).map((part, i) =>
    <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>);
  const title = kind === 'component'
    ? <>&lt;{identifier}<span> /&gt;</span></>
    : <>{identifier}{kind === 'function' && <span>()</span>}</>;
  const traps = mistakes(name);
  return (
    <div className="page" data-template="reference">
      <div className="category">{category}</div>
      <h1 tabIndex={-1}>{title}</h1>
      <nav className="section-links" aria-label="On this page">
        <a href="#demo">Live demo</a>
        <a href="#guidance">When to use it</a>
        <a href="#api">API reference</a>
        <a href="#compatibility">Compatibility</a>
      </nav>
      {demo}
      <section className="guidance" aria-labelledby="guidance">
        <h2 id="guidance">When to use it</h2>
        {since && <p className="since">Added in <Link to="changelog">{since}</Link></p>}
        <p><Inline text={when} /></p>
        <h3>Good to know</h3>
        <ul>{notes.map(point => <li key={point}><Inline text={point} /></li>)}</ul>
        {traps.length > 0 && <>
          <h3>Common mistakes</h3>
          <ul>{traps.map(trap => <li key={trap}><Inline text={trap} /></li>)}</ul>
        </>}
        {related.length > 0 && <>
          <h3>See also</h3>
          <p className="related">{related.map(other => <Link key={other} to={other}>{other}</Link>)}</p>
        </>}
      </section>
      {api}
      <section className="reference" aria-labelledby="compatibility">
        <h2 id="compatibility">Compatibility</h2>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Compatibility">
          <table>
            <thead><tr><th scope="col">Where</th><th scope="col">What to know</th></tr></thead>
            <tbody>{compatibility(name).map(([where, what]) => (
              <tr key={where}><th scope="row">{where}</th><td><Inline text={what} /></td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="related"><Link to="nextjs">Next.js and server rendering</Link><Link to="react-native">React Native</Link><Link to="stability">Stability promise</Link></p>
      </section>
      <nav className="pager" aria-label="Previous and next">
        <Link to={previous}><Icon id="arrow" />{previous}</Link>
        <Link to={next}>{next}<Icon id="arrow" /></Link>
      </nav>
    </div>
  );
}
