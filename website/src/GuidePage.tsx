import { EvalDownloads, EvalSummary } from './EvalResults';
import { type ComponentType, lazy, memo, Suspense } from 'react';
import sizes from '../.generated/sizes.json';
import budgets from '../.generated/budgets.json';
import total from '../.generated/size.json';
import aiSizes from '../.generated/ai-sizes.json';
import { Edit } from './ExampleTools';
import { Explore } from './Explore';
import type { DirectoryProps } from './DirectoryBlock';
import { Copy } from './Controls';
import { isHookName } from './catalog';
import { LiveExample } from './LiveExample';
import { Code, Snippet } from './Code';
import { componentDocs, componentNames, isComponentName, type Entry } from './components';
import { Inline } from './Inline';
import { Link } from './router';
import { guides, isGuideName, type Block, type GuideName } from './guides';
import { published, releases } from './changelog';
import { PACKAGE } from './seo';

// Prerender interactive guides and load their controls only on pages that use them.
const ClientSetup = import.meta.env.SSR
  ? (await import('./ClientSetup')).default
  : lazy(() => import('./ClientSetup'));

const DirectoryBlock = import.meta.env.SSR
  ? (await import('./DirectoryBlock')).default
  : lazy(() => import('./DirectoryBlock'));

// Keep the server's links visible if a layout update happens while the controls are loading.
const Directory = memo(function Directory({ block }: DirectoryProps) {
  return <Suspense fallback={null}><DirectoryBlock block={block} /></Suspense>;
});

/** The live demos are code the page only needs once it is opened, so they arrive in a chunk of their own. */
const Benchmarks = lazy(() => import('./Benchmarks'));
const demos: Partial<Record<GuideName, ComponentType>> = {
  components: lazy(() => import('./showcase/pages').then((m) => ({ default: m.Components }))),
  'data-table': lazy(() => import('./showcase/pages').then((m) => ({ default: m.DataTablePage }))),
  charts: lazy(() => import('./showcase/pages').then((m) => ({ default: m.ChartsPage }))),
  dashboard: lazy(() => import('./showcase/pages').then((m) => ({ default: m.DashboardPage }))),
  'data-engine': lazy(() => import('./showcase/pages').then((m) => ({ default: m.EnginePage }))),
  'agent-evals': lazy(() => import('./showcase/pages').then((m) => ({ default: m.EvalsPage }))),
  ai: lazy(() => import('./showcase/pages').then((m) => ({ default: m.AiOverview }))),
};

/** What a page calls its live part, when "Live demos" would undersell it. */
const demoTitles: Partial<Record<GuideName, string>> = { 'agent-evals': 'One Hooklink 1.7 app', ai: 'Try it' };

const packageNames = { ui: '@koiwu/react-hooklink-ui', data: '@koiwu/react-hooklink-data' } as const;

const isCommand = /^(npm|npx|yarn|pnpm|claude|hooklink) /;

/** Each command is its own line with its own copy icon. */
function Commands({ code }: { code: string }) {
  return code.split('\n').map((line) => <Snippet key={line} label={line.includes('install') ? 'Install command' : 'Command'} code={line}/>);
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return blocks.map((block, i) => {
    switch (block.type) {
      case 'p':
        return <p key={i}><Inline text={block.text} /></p>;
      case 'h':
        return <h2 key={i} id={'section-' + i}>{block.text}</h2>;
      case 'client-setup':
        return <Suspense key={i} fallback={null}><ClientSetup clients={block.clients} /></Suspense>;
      case 'directory':
      case 'package-directory':
        return <Directory key={i} block={block} />;
      case 'links':
        return <p key={i} className="related">{block.pages.map((page) => <Link key={page} to={page}>{isGuideName(page) ? guides[page].title : page}</Link>)}</p>;
      case 'list':
        return <ul key={i}>{block.items.map((item) => <li key={item}><Inline text={item} /></li>)}</ul>;
      case 'command':
        return <Commands key={i} code={block.code}/>;
      case 'example':
        return <section className="recipe" key={i}>
          <div><strong>{block.name}.tsx</strong><Edit name={block.name} code={block.code}/><Copy label="Copy" value={block.code}/></div>
          <Code numbered code={block.code}/>
        </section>;
      case 'code':
        return block.code.split('\n').every((line) => isCommand.test(line)) ? <Commands key={i} code={block.code}/> : <Code key={i} code={block.code} />;
      case 'copy':
        return <div key={i} className="copybox" role="group" aria-label={block.title}>
          <div><strong>{block.title}</strong><Copy label="Copy" value={block.value} description={`Copy the line for ${block.title}`}/></div>
          <p>{block.value}</p>
        </div>;
      case 'table':
        return (
          <div key={i} className={block.comparison ? 'table-wrap comparison' : 'table-wrap'} tabIndex={0} role="region"
            aria-label={block.comparison ? block.head.join(', ') : 'Table, scrolls sideways'}>
            <table>
              <thead><tr>{block.head.map((cell) => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
              <tbody>
                {block.rows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, j) => {
                      const content = isHookName(cell) ? <Link to={cell}>{cell}</Link> : <Inline text={cell} />;
                      if (j === 0) return <th key={j} scope="row">{content}</th>;
                      return (
                        <td key={j}>
                          {block.comparison && <span className="column-label" aria-hidden="true">{block.head[j]}</span>}
                          {content}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
    }
  });
}

/** What to say about getting a package that arrived with 1.2. */
function Install({ of, withData = false }: { of: 'ui' | 'data'; withData?: boolean }) {
  const name = packageNames[of];
  if (published[of]) {
    const command = of === 'ui' ? `npm install ${name} ${PACKAGE}${withData ? ' ' + packageNames.data : ''}` : `npm install ${name}`;
    return <Snippet code={command} label="Install packages" />;
  }
  return (
    <p className="hint soon">
      <strong>{name}</strong> is not on npm yet{of === 'ui' ? ', and it needs @koiwu/react-hooklink-data for the table and charts' : ''}. This page
      describes the API of its first version, 0.1.0, which ships with the Hooklink 1.2 launch; the source is in the repository.
    </p>
  );
}

function Changelog() {
  return (
    <>
      <nav aria-label="Releases" className="timeline-nav">
        <ol className="timeline">
          {releases.map((release) => (
            <li key={release.version}>
              <a href={`#v${release.version.replaceAll('.', '-')}`}>
                <b>{release.version}</b>
                {release.date && <time dateTime={release.date}>{release.date}</time>}
                <span>{release.headline}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {releases.map((release) => (
        <section key={release.version} className="release" aria-labelledby={`h-${release.version.replaceAll('.', '-')}`} id={`v${release.version.replaceAll('.', '-')}`}>
          <h2 id={`h-${release.version.replaceAll('.', '-')}`}>
            {release.version}
            {release.date && <time dateTime={release.date}>{release.date}</time>}
          </h2>
          <p className="release-headline">{release.headline}</p>
          <p><Inline text={release.summary} /></p>
          {release.sections.map((section) => (
            <section key={section.heading}>
              <h3><Inline text={section.heading} /></h3>
              <ul>{section.items.map((item) => <li key={item}><Inline text={item} /></li>)}</ul>
            </section>
          ))}
        </section>
      ))}
      <p className="hint">
        The full list, including every fix, is in the <a href="https://github.com/wuuster/koiwu/blob/master/react-hooklink/CHANGELOG.md">CHANGELOG</a> in
        the repository. See <Link to="whats-new">what's new in this version</Link>.
      </p>
    </>
  );
}

/** The size of every core and AI export, measured when the site is built. */
function Sizes() {
  const table = (label: string, rows: [string, number][], limits?: Record<string, number>) => (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={label + ', scrolls sideways'}>
      <table>
        <thead><tr><th scope="col">Export</th><th scope="col">Gzipped (bytes)</th>{limits && <th scope="col">Budget</th>}</tr></thead>
        <tbody>{rows.map(([name, bytes]) => (
          <tr key={name}><th scope="row">{isHookName(name) || isComponentName(name) ? <Link to={name}>{name}</Link> : name}</th><td>{bytes.toLocaleString('en-US')}</td>{limits && <td>{limits[name]?.toLocaleString('en-US')}</td>}</tr>
        ))}</tbody>
      </table>
    </div>
  );
  return (
    <section aria-labelledby="sizes">
      <h2 id="sizes">Size of each import</h2>
      <p>Import only what you use. Each row is a production build of that export alone, with React left out, minified with esbuild and gzipped, the same way CI checks the budgets. Shared helpers make the numbers non-additive. The unpacked size npm shows counts documentation that never reaches your bundle.</p>
      <h3>Core</h3>
      <p>Every export of <code>@koiwu/react-hooklink</code>. All of them together come to {total.all.toLocaleString('en-US')} bytes.</p>
      <p>Core has no dependencies. Each export also has a size budget, {budgets.usual.toLocaleString('en-US')} bytes unless the spec gives a reason for more, and CI fails when one is over it.</p>
      {table('Size of each core export', sizes as [string, number][], budgets.budgets)}
      <h3>AI package</h3>
      <p>Each piece of <code>@koiwu/react-hooklink-ai</code>, with React and the other Hooklink packages left out, as an app that has them already would see. React and Hooklink core are peers. File questions also use the data package.</p>
      {table('Size of each AI piece', aiSizes as [string, number][])}
    </section>
  );
}

/** Which pages of the components each guide lists. */
const listed: Partial<Record<GuideName, Entry>> = { components: 'forms', 'data-table': 'table', charts: 'charts', 'data-engine': 'data' };

/** One link for each component, so none is hard to find. */
function ComponentIndex({ entry }: { entry: Entry }) {
  const found = componentNames.filter((name) => componentDocs[name].entry === entry);
  return (
    <section aria-labelledby="every-part" className="index">
      <h2 id="every-part" className="labs-title">API reference</h2>
      <ul className="index-list">
        {found.map((name) => (
          <li key={name}>
            <Link to={name}><b>{name}</b><span>{componentDocs[name].does}</span></Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GuidePage({ name }: { name: GuideName }) {
  const guide = guides[name];
  const Demos = demos[name];
  const outline = guide.blocks.flatMap((block, i) =>
    block.type === 'h' ? [{ id: 'section-' + i, text: block.text }] : []);
  return (
    <div data-template={Demos ? 'overview' : 'guide'} className={'page guide-page' + (Demos ? ' wide' : '')}>
      <div className="category">{guide.category}</div>
      <h1 tabIndex={-1}>{guide.title}</h1>
      <p className="lead-text"><Inline text={guide.lead} /></p>
      {!Demos && outline.length >= 5 && (
        <details className="guide-outline">
          <summary>On this page</summary>
          <nav aria-label="On this page">
            {outline.map(({ id, text }) => <a key={id} href={'#' + id}>{text}</a>)}
          </nav>
        </details>
      )}
      {name === 'versions' && <div className="archive">
        {releases.filter(r => r.version.startsWith('1.')).map(r =>
          <a key={r.version} download={`hooklink-${r.version}.md`} href={import.meta.env.BASE_URL + 'versions/' + r.version + '.md'}>
            <strong>{r.version}</strong><span>{r.headline}</span><b>README ↓</b>
          </a>)}
      </div>}
      {name === 'benchmarks' && <>
        <h2>Render counts</h2>
        <Explore/>
        <h2>Local CSV test</h2>
        <p>One run measures worker startup and opening a generated file, then sorting by amount and returning the first 50 rows. Sample generation is excluded. Timings vary with device and load.</p>
        <LiveExample><Benchmarks/></LiveExample>
        <Sizes/>
      </>}
      {Demos && <nav className="section-links" aria-label="On this page">
        <a href="#live-demos">{demoTitles[name] ?? 'Live demos'}</a>
        {listed[name] && <a href="#every-part">API reference</a>}
        <a href="#details">{name === 'agent-evals' ? 'Packages and method' : 'Guide'}</a>
        {name === 'agent-evals' && <a href="#downloads">Downloads</a>}
      </nav>}
      {guide.package && <Install of={guide.package} withData={name === 'data-table' || name === 'charts' || name === 'dashboard'} />}
      {Demos && (
        <section aria-labelledby="live-demos">
          <h2 id="live-demos" className="labs-title">{demoTitles[name] ?? 'Live demos'}</h2>
          {name === 'agent-evals' && <EvalSummary />}
          <LiveExample>
            <Demos />
          </LiveExample>
          {name === 'agent-evals' && <EvalDownloads />}
        </section>
      )}
      {listed[name] && <ComponentIndex entry={listed[name]!} />}
      <div className="prose" id="details">
        {name === 'changelog' ? <Changelog /> : <Blocks blocks={guide.blocks} />}
      </div>
    </div>
  );
}
