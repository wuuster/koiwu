import { type ComponentType, lazy } from 'react';
import { LiveExample } from './LiveExample';
import { Code, Snippet } from './Code';
import { Icon } from './Controls';
import { componentDocs, componentGroups, componentNames, isComponentName, importPaths, packageOfEntry, stylesFor, type ComponentDoc, type ComponentName, type Entry } from './components';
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
  ai: `npm install @koiwu/react-hooklink-ai ${PACKAGE}`,
  aiHooks: `npm install @koiwu/react-hooklink-ai ${PACKAGE}`,
  aiData: `npm install @koiwu/react-hooklink-ai ${PACKAGE} @koiwu/react-hooklink-data`,
};

/** The guide each package's pages belong to, linked from the line above the title. */
const home: Record<Entry, 'components' | 'data-table' | 'charts' | 'data-engine' | 'ai'> = {
  forms: 'components', table: 'data-table', charts: 'charts', data: 'data-engine', ai: 'ai', aiHooks: 'ai', aiData: 'ai',
};

/** Hooks and plain functions are titled `name()`, components `<Name />`. */
const isFunction = (name: string) => /^(use|from)[A-Z]/.test(name);

export function ComponentPage({ name }: { name: ComponentName }) {
  const doc: ComponentDoc = componentDocs[name];
  const isHook = isFunction(name);
  const { from } = importPaths[doc.entry];
  const available = published[packageOfEntry(doc.entry)];
  const styles = stylesFor(doc.entry);
  const importLine = [`import { ${name} } from '${from}';`, ...styles.map((file) => `import '${file}';`)].join('\n');

  // Previous and next follow the sidebar, within the same package.
  const pack = packageOfEntry(doc.entry);
  const ordered = componentGroups.flatMap((group) => componentNames.filter((n) => componentDocs[n].group === group && packageOfEntry(componentDocs[n].entry) === pack));
  const index = ordered.indexOf(name);
  const previous = ordered[(index + ordered.length - 1) % ordered.length]!;
  const next = ordered[(index + 1) % ordered.length]!;
  const related = doc.related.filter((r) => isComponentName(r) || isHookName(r));

  // The same template as a hook page: demo, when to use it, API reference, previous and next.
  return (
    <div className="page">
      <div className="category">
        <Link to={home[doc.entry]}>{doc.group}</Link>
      </div>
      <h1 tabIndex={-1}>{isHook ? <>{name}<span>()</span></> : <>&lt;{name}<span> /&gt;</span></>}</h1>
      <nav className="section-links" aria-label="On this page">
        <a href="#demo">Live demo</a>
        <a href="#guidance">When to use it</a>
        <a href="#api">API reference</a>
      </nav>
      <p className="hint"><Inline text={doc.lead} /></p>
      <div id="demo">
        <LiveExample>
          <Demo name={name} />
        </LiveExample>
      </div>
      <section className="guidance" aria-labelledby="guidance">
        <h2 id="guidance">When to use it</h2>
        <h3>Good to know</h3>
        <ul>{doc.notes.map((note) => <li key={note}><Inline text={note} /></li>)}</ul>
        {related.length > 0 && (
          <>
            <h3>See also</h3>
            <p className="related">{related.map((r) => <Link key={r} to={r as ComponentName}>{r}</Link>)}</p>
          </>
        )}
      </section>
      <section className="reference">
        <h2 id="api">API reference</h2>
        <h3>Install and import</h3>
        <Snippet code={needs[doc.entry]} label="Install packages" />
        <Snippet code={importLine} label="Import into your app" />
        {doc.example && (
          <>
            <h3>Example</h3>
            <p><Inline text={doc.example.intro} /></p>
            <Code code={doc.example.code} />
          </>
        )}
        <h3>{isHook ? 'Arguments and result' : 'Props'}</h3>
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
      </section>
      <nav className="pager" aria-label="Previous and next">
        <Link to={previous}><Icon id="arrow" />{previous}</Link>
        <Link to={next}>{next}<Icon id="arrow" /></Link>
      </nav>
    </div>
  );
}
