import { type ComponentType, lazy } from 'react';
import { LiveExample } from './LiveExample';
import { Code, Snippet } from './Code';
import { componentDocs, isComponentName, importPaths, packageOfEntry, stylesFor, type ComponentDoc, type ComponentName, type Entry } from './components';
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

  return (
    <div className="page guide-page wide">
      <div className="category">
        <Link to={home[doc.entry]}>{doc.group}</Link>
      </div>
      <h1 tabIndex={-1}>{isHook ? <>{name}<span>()</span></> : <>&lt;{name}<span> /&gt;</span></>}</h1>
      <p className="lead-text"><Inline text={doc.lead} /></p>
      <nav className="section-links" aria-label="On this page">
        <a href="#try-it">Live demo</a>
        <a href="#install">Setup</a>
        <a href="#props">{isHook ? 'Arguments and result' : 'Props'}</a>
        {doc.example && <a href="#in-your-app">In your app</a>}
        <a href="#usage">Usage notes</a>
      </nav>
      <section aria-labelledby="try-it">
        <h2 id="try-it" className="labs-title">Try it</h2>
        <LiveExample>
          <Demo name={name} />
        </LiveExample>
      </section>
      <section className="setup" aria-labelledby="install">
        <h2 id="install">Install and import</h2>
        {!available && (
          <p className="hint soon">
            Coming in Hooklink 1.5. The AI package’s first version, 0.1.0, is in the repository and installs from npm once 1.5 is released.
          </p>
        )}
        <Snippet code={needs[doc.entry]} label="Install packages" />
        <Snippet code={importLine} label="Import into your app" />
      </section>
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
        {doc.example && (
          <>
            <h2 id="in-your-app">In your app</h2>
            <p><Inline text={doc.example.intro} /></p>
            <Code code={doc.example.code} />
          </>
        )}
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
