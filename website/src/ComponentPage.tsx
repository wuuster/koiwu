import { type ComponentType, lazy } from 'react';
import { LiveExample } from './LiveExample';
import { Snippet } from './Code';
import { componentDocs, isComponentName, importPaths, type ComponentName, type Entry } from './components';
import { isHookName } from './catalog';
import { Inline } from './Inline';
import { Link } from './router';
import { published } from './changelog';
import { PACKAGE } from './seo';

/** The live demo and its code arrive in the chunk of their own, with the two packages they use. */
const Demo = lazy(() => import('./showcase/pages').then((m) => ({ default: m.ComponentDemo }))) as ComponentType<{ name: ComponentName }>;

const needs: Record<Entry, string> = {
  forms: `npm install @koiwu/react-hooklink-ui ${PACKAGE}`,
  table: `npm install @koiwu/react-hooklink-ui ${PACKAGE} @koiwu/react-hooklink-data`,
  charts: `npm install @koiwu/react-hooklink-ui ${PACKAGE} @koiwu/react-hooklink-data`,
  data: 'npm install @koiwu/react-hooklink-data',
};

export function ComponentPage({ name }: { name: ComponentName }) {
  const doc = componentDocs[name];
  const isHook = doc.group === 'Data hooks';
  const { from, css } = importPaths[doc.entry];
  const available = published[doc.entry === 'data' ? 'data' : 'ui'];
  const styles = [
    ...(doc.entry === 'table' || doc.entry === 'charts' ? [importPaths.forms.css] : []),
    ...(doc.entry === 'charts' ? [importPaths.table.css] : []),
    css,
  ].filter(Boolean);
  const importLine = [`import { ${name} } from '${from}';`, ...styles.map((file) => `import '${file}';`)].join('\n');

  return (
    <div className="page guide-page wide">
      <div className="category">
        <Link to={({ forms: 'components', table: 'data-table', charts: 'charts', data: 'data-engine' } as const)[doc.entry]}>{doc.group}</Link>
      </div>
      <h1 tabIndex={-1}>{isHook ? <>{name}<span>()</span></> : <>&lt;{name}<span> /&gt;</span></>}</h1>
      <p className="lead-text"><Inline text={doc.lead} /></p>
      <nav className="section-links" aria-label="On this page">
        <a href="#try-it">Live demo</a>
        {available && <a href="#install">Setup</a>}
        <a href="#props">{isHook ? 'Arguments and result' : 'Props'}</a>
        <a href="#usage">Usage notes</a>
      </nav>
      <section aria-labelledby="try-it">
        <h2 id="try-it" className="labs-title">Try it</h2>
        <LiveExample>
          <Demo name={name} />
        </LiveExample>
      </section>
      {available && (
        <section className="setup" aria-labelledby="install">
          <h2 id="install">Install and import</h2>
          <Snippet code={needs[doc.entry]} label="Install packages" />
          <Snippet code={importLine} label="Import into your app" />
        </section>
      )}
      <div className="prose">
        <h2 id="props">{isHook ? 'Arguments and result' : 'Props'}</h2>
        <div className="table-wrap" tabIndex={0} role="region" aria-label={isHook ? 'Arguments and result' : 'Props'}>
          <table>
            <thead><tr><th scope="col">{isHook ? 'Name' : 'Prop'}</th><th scope="col">Type</th><th scope="col">What it does</th></tr></thead>
            <tbody>
              {doc.props.map(([prop, type, what]) => (
                <tr key={prop}>
                  <th scope="row"><code>{prop}</code></th>
                  <td>{type ? <code>{type}</code> : ''}</td>
                  <td><Inline text={what} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h2 id="usage">Usage notes</h2>
        <ul>{doc.notes.map((note) => <li key={note}><Inline text={note} /></li>)}</ul>
        {doc.related.length > 0 && (
          <>
            <h2>See also</h2>
            <p className="related">
              {doc.related.filter((r) => isComponentName(r) || isHookName(r)).map((r) => <Link key={r} to={r as ComponentName}>{r}</Link>)}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
