import { useSyncExternalStore } from 'react';
import { catalog, groups, names } from './catalog';
import { Copy } from './Controls';
import { Inline } from './Inline';
import { descriptionOf, introOf } from './library';
import { version, releaseLine } from './versions';
import { Link } from './router';
import { HeroSlider } from './HeroSlider';
import type { Route } from './seo';
import { componentDocs, type ComponentDoc, type ComponentName, packageOfEntry } from './components';
import { ADD_MCP, PACKAGE } from './seo';
import sizes from '../.generated/size.json';

const firstSentence = (text = '') => text.split(/(?<=\.) /)[0]!;

function NewIn() {
  return (
    <section className="new-in" aria-labelledby="new-in">
      <div className="release-art" aria-hidden="true"><svg viewBox="0 0 100 86" fill="none">
        <path d="m50 3 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z" fill="#ffe5a3" />
        <path d="M20 45h60v29a5 5 0 0 1-5 5H25a5 5 0 0 1-5-5Z" fill="#ed526e" />
        <rect x="15" y="34" width="70" height="15" rx="4" fill="#ff8093" />
        <path d="M45 34h10v45H45Z" fill="#ffe5a3" />
        <path d="M50 34C22 36 25 13 37 19c6 3 10 10 13 15Zm0 0c28 2 25-21 13-15-6 3-10 10-13 15Z" stroke="#ffe5a3" strokeWidth="5" strokeLinejoin="round" />
        <path d="M10 12v10M5 17h10M88 61v10M83 66h10" stroke="#b6ffe2" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="86" cy="24" r="2.5" fill="#fff5dc" /><circle cx="11" cy="60" r="2" fill="#fff5dc" />
      </svg><span>{releaseLine}</span></div>
      <div>
        <p className="eyebrow-small">Version {version}</p>
        <h2 id="new-in">AI pieces that people can trust</h2>
        <p>
          {releaseLine} adds <code>@koiwu/react-hooklink-ai</code>: streaming and chat components, an approval step for tool calls,
          questions about your data and form suggestions. It has no runtime dependencies, and core keeps none. Coding agents can now
          read Hooklink’s docs over MCP.
        </p>
        <p className="new-links">
          <Link to="ai">AI overview</Link>
          <Link to="MessageList">MessageList</Link>
          <Link to="ToolCall">ToolCall</Link>
          <Link to="useDataAnswer">useDataAnswer</Link>
          <Link to="mcp-server">MCP server</Link>
        </p>
      </div>
    </section>
  );
}

function Hero() {
  return (
    <section className="hero">
      <HeroSlider
        first={<>
          <p className="eyebrow"><i />Hooklink {version} · React + TypeScript · Built for agents and AI apps</p>
          <h1 tabIndex={-1}>Small, typed React hooks for <em>devs and AI coding agents.</em></h1>
          <div className="lede-pair">
            <p className="lede">
              Hooks, forms, tables and charts for React, now with a package for AI features: streamed chat that screen readers follow,
              tool calls a person approves, and exact answers about your data. Every package ships its docs inside, so Claude Code, Codex and
              other agents use Hooklink the way it’s documented.
            </p>
            <p className="lede lede-note">
              The hooks package is tree-shakable (<code>sideEffects: false</code>) with no dependencies beyond React, so your app ships only what you import.
              <code>useBoolean</code> alone adds under 1&nbsp;kB gzipped, and every export together is about {Math.round(sizes.all / 1000)}&nbsp;kB.
            </p>
          </div>
        </>}
      />
      <div className="installs">
        <Copy label={`npm i ${PACKAGE}`} value={`npm i ${PACKAGE}`} />
        <Copy label={ADD_MCP} value={ADD_MCP} />
      </div>
      <NewIn />
    </section>
  );
}

/** The components, charts and data hooks of the other packages, one section for each of their groups. */
function PieceSections({ from }: { from: Array<'ui' | 'data' | 'ai'> }) {
  const pieces = Object.entries(componentDocs) as Array<[ComponentName, ComponentDoc]>;
  return from.map((pack) => {
    const own = pieces.filter(([, doc]) => packageOfEntry(doc.entry) === pack);
    return [...new Set(own.map(([, doc]) => doc.group))].map((group) => (
      <section key={group}>
        <h2>{{ ui: 'UI', data: 'Data', ai: 'AI' }[pack]} · {group}</h2>
        <ul>
          {own
            .filter(([, doc]) => doc.group === group)
            .map(([name, doc]) => (
              <li key={name}>
                <Link to={name}>
                  {name}
                  <span><Inline text={firstSentence(doc.lead)} /></span>
                </Link>
              </li>
            ))}
        </ul>
      </section>
    ));
  });
}

function Catalog() {
  return (
    <div className="catalog" id="catalog">
      {groups.map((group) => (
        <section key={group}>
          <h2>{group}</h2>
          {introOf(group)[0] && <p className="lead"><Inline text={introOf(group)[0]!} /></p>}
          <ul>
            {names
              .filter((name) => catalog[name].group === group)
              .map((name) => (
                <li key={name}>
                  <Link to={name}>
                    {name}
                    <span><Inline text={firstSentence(descriptionOf(name)[0])} /></span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <PieceSections from={['ui', 'data']} />
    </div>
  );
}

const noSubscription = () => () => {};
// Stored backwards: the build joins plain pieces back into one string that address harvesters can read.
const emailAddress = () => [...'moc.liamg@nayeb.uwiok'].reverse().join('');

/**
 * The way to reach the creator. The address is put together in the browser, so it is not
 * in the HTML that scrapers read. Without JavaScript the link goes to koiwu.com instead.
 */
function Contact() {
  const email = useSyncExternalStore(noSubscription, emailAddress, () => '');
  return email ? <a href={'mailto:' + email}>Email</a> : <a href="https://koiwu.com">Contact</a>;
}

function About() {
  return (
    <footer className="about" id="about">
      <h2>Meet the creator</h2>
      <h3 className="creator-name">Koiwu Beyan</h3>
      <p className="creator-credit">Creator and architect of Hooklink</p>
      <p>Senior Full-Stack Engineer · Frontend &amp; AI Platforms</p>
      <p className="links">
        <a href="https://koiwu.com">Website</a>
        <a href="https://github.com/wuuster">GitHub</a>
        <a href="https://www.linkedin.com/in/koiwubeyan">LinkedIn</a>
        <Contact />
      </p>
    </footer>
  );
}

export function Home() {
  return (
    <div className="page home">
      <Hero />
      <div className="catalog"><PieceSections from={['ai']} /></div>
      <Catalog />
      <About />
    </div>
  );
}

/** Shown for an address that is not a page of the site. It stays out of search results. */
export function NotFound() {
  return (
    <div className="page home">
      <div className="category">404</div>
      <h1 tabIndex={-1}>Page not found</h1>
      <p className="hint">There is no page at this address. Pick a hook below, or <Link to="">start from the home page</Link>.</p>
      <Catalog />
      <About />
    </div>
  );
}
