import { type ComponentType, lazy, useState, useSyncExternalStore } from 'react';
import { useInterval, useReducedMotion } from '@koiwu/react-hooklink';
import { catalog, groups, names } from './catalog';
import { Copy, Icon } from './Controls';
import { Inline } from './Inline';
import { descriptionOf, introOf } from './library';
import { version, releaseLine } from './versions';
import { LiveExample } from './LiveExample';
import { Link } from './router';
import type { Route } from './seo';
import type { ComponentName } from './components';
import { PACKAGE } from './seo';
import sizes from '../.generated/size.json';

const firstSentence = (text = '') => text.split(/(?<=\.) /)[0]!;

const facts = [
  'React 18 & 19',
  'TypeScript',
  'Tree-shakable',
  'SSR compatible',
  'MIT license',
];

/** A component page's demo, loaded with the other live demos once the page is open. */
const FeaturedDemo = lazy(() => import('./showcase/pages').then((m) => ({ default: m.ComponentDemo }))) as ComponentType<{ name: ComponentName }>;

/** One line at a time, each linking to the page that shows it. */
const highlights: Array<{ text: string; to: Route }> = [
  { text: 'Screen readers hear sentences, not tokens', to: 'useStreamAnnouncer' },
  { text: 'Nothing runs until a person approves', to: 'ToolCall' },
  { text: 'The model never adds up your numbers', to: 'useDataAnswer' },
  { text: '12–15% cheaper agent runs with one line', to: 'agent-evals' },
  { text: 'Core: zero dependencies', to: 'benchmarks' },
];

/**
 * The highlights, one at a time. It moves on every few seconds, and stops on a press of Pause, while
 * the pointer or focus is on it, so a link never changes as it is chosen, and when the person prefers
 * reduced motion; Next steps through them either way. It is not a live
 * region: a change nobody asked for is not read out.
 */
function Highlights() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const next = () => setIndex((i) => (i + 1) % highlights.length);
  useInterval(next, reduced || paused || hovered || focused ? null : 4000);
  const { text, to } = highlights[index]!;

  return (
    <div
      className="highlights"
      role="group"
      aria-label="Highlights"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      {/* Only the link holds focus still: after a press of Play, the button keeps focus and it must move again. */}
      <span onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
        <Link to={to}>{text}</Link>
      </span>
      {!reduced && (
        <button type="button" onClick={() => setPaused((p) => !p)}>{paused ? 'Play' : 'Pause'}</button>
      )}
      <button type="button" onClick={next} aria-label={`Next highlight, ${index + 1} of ${highlights.length}`}>Next</button>
    </div>
  );
}

/** The headline result of the 1.3 agent evals, linked to the page that shows the numbers. */
function EvalsCallout() {
  return (
    <Link className="evals-callout" to="agent-evals">
      <span className="evals-figure">
        <strong>12–15%</strong>
        <span>cheaper per task</span>
      </span>
      <span className="evals-copy">
        <b>One line in <code>AGENTS.md</code> cut Claude Code’s cost</b>
        <span className="evals-bars" aria-hidden="true">
          <span>Before</span><i />
          <span>With the line</span><i />
        </span>
        <span className="evals-note">Same pass rate · 360 eval runs</span>
        <span className="evals-more">See the results <span aria-hidden="true">→</span></span>
      </span>
    </Link>
  );
}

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
      <p className="eyebrow"><i />Hooklink {version} · React + TypeScript · Built for agents and AI apps</p>
      <h1 tabIndex={-1}>Small, typed React hooks for <em>developers and coding agents.</em></h1>
      <p className="lede">
        Hooks, forms, tables and charts for React, now with a package for AI features: streamed chat that screen readers follow,
        tool calls a person approves, and exact answers about your data. Every package ships its docs inside, so Claude Code, Codex and
        other agents use Hooklink the way it’s documented.
      </p>
      <Highlights />
      <p className="lede lede-note">
        The hooks package is tree-shakable (<code>sideEffects: false</code>) with no dependencies beyond React, so your app ships only what you import.
        <code>useBoolean</code> alone adds under 1&nbsp;kB gzipped, and every export together is about {Math.round(sizes.all / 1000)}&nbsp;kB.
      </p>
      <div className="actions">
        <Copy label={`npm install ${PACKAGE}`} value={`npm install ${PACKAGE}`} />
        <Link className="cta" to="getting-started">Get started<Icon id="arrow" /></Link>
        <a className="cta ghost" href="#catalog">Browse hooks</a>
      </div>
      <ul className="facts">
        {facts.map((fact) => <li key={fact}>{fact === 'Tree-shakable' ? <Link to="benchmarks">{fact}</Link> : fact}</li>)}
      </ul>
      <NewIn />
      <EvalsCallout />
      <Showcase />
      <nav className="tracks" aria-label="Explore Hooklink">
        <Link to="useForm">Forms</Link>
        <Link to="useFocusTrap">Accessibility</Link>
        <Link to="dashboard">Live dashboard</Link>
        <Link to="benchmarks">Benchmarks</Link>
      </nav>
    </section>
  );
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

/** The AI pieces, whose demos the home page takes turns showing. */
const featured: ComponentName[] = [
  'MessageList', 'ToolCall', 'useDataAnswer', 'useFormSuggestions', 'StreamingText',
  'useTextStream', 'useStickToBottom', 'useStreamAnnouncer', 'fromAISDK',
];

/**
 * One AI demo at a time, a random one on each load. It moves on every 12 seconds until the person uses the
 * demo or chooses Pause, waits while the pointer or focus is on it, and stays still for reduced motion.
 */
function Rotation() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(() => Math.floor(Math.random() * featured.length));
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState({ pointer: false, focus: false });
  const move = (by: number) => setIndex((i) => (i + by + featured.length) % featured.length);
  useInterval(() => move(1), reduced || paused || busy.pointer || busy.focus ? null : 12_000);
  const name = featured[index]!;

  return (
    <div className="rotation">
      <div className="pick" role="group" aria-label="Choose a demo">
        <button type="button" onClick={() => { setPaused(true); move(-1); }}>Previous</button>
        <span>{index + 1} of {featured.length}</span>
        <button type="button" onClick={() => { setPaused(true); move(1); }}>Next</button>
        {!reduced && <button type="button" onClick={() => setPaused((p) => !p)}>{paused ? 'Play' : 'Pause'}</button>}
      </div>
      <div
        className="rotation-demo"
        onPointerEnter={() => setBusy((b) => ({ ...b, pointer: true }))}
        onPointerLeave={() => setBusy((b) => ({ ...b, pointer: false }))}
        onFocus={() => setBusy((b) => ({ ...b, focus: true }))}
        onBlur={() => setBusy((b) => ({ ...b, focus: false }))}
        // A demo someone has started is theirs: it must not be swapped away with what they did in it.
        onPointerDown={() => setPaused(true)}
        onKeyDown={() => setPaused(true)}
      >
        <LiveExample key={index}><FeaturedDemo name={name} /></LiveExample>
      </div>
    </div>
  );
}

/** Drawn in the browser only, so the random choice never differs from the prerendered page. */
function Showcase() {
  return <LiveExample><Rotation /></LiveExample>;
}

export function Home() {
  return (
    <div className="page home">
      <Hero />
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
