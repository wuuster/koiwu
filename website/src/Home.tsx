import { useSyncExternalStore } from 'react';
import { catalog, groupId, groups, names } from './catalog';
import { Icon } from './Controls';
import { FeaturedLinks } from './Directory';
import { Inline } from './Inline';
import { descriptionOf, introOf } from './library';
import { version, releaseLine } from './versions';
import { Link } from './router';
import { HeroSlider } from './HeroSlider';
import type { Route } from './seo';
import { componentDocs, type ComponentDoc, type ComponentName, packageOfEntry } from './components';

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
        <h2 id="new-in">Shorter docs. Faster search.</h2>
        <p>
          A short <code>docs/api.md</code> in each package gives coding agents every export, the docs server answers in fewer words,
          and repeat searches in large files are much faster. The hooks, components and tools you use stay in place.
        </p>
        <p className="new-links">
          <Link to="whats-new">What’s new</Link>
          <Link to="versions">Upgrade</Link>
          <Link to="mcp-server">MCP server</Link>
          <Link to="ai">AI overview</Link>
        </p>
      </div>
    </section>
  );
}

function Hero() {
  return (
    <section className="hero">
      {/* Outside the banner, whose slides come and go: the page always has its heading. */}
      <h1 className="sr" tabIndex={-1}>Hooklink: the React toolkit for developers and AI agents</h1>
      <HeroSlider
        first={<>
          <p className="eyebrow"><i />Hooklink · React. TypeScript. AI-ready.</p>
          <h2 className="hero-title">The React toolkit for <em>developers and AI agents.</em></h2>
          <p className="lede">New in 1.7: much faster repeat searches in large files, shorter docs for AI agents, a 40% smaller core install, and fixes for data, charts and forms.</p>
          <p className="lede lede-note">Tested: 15% lower cost per passing task than 1.6. With the docs server, 54 of 54 passed, 27% cheaper than other libraries with about 60% less code. <Link to="agent-evals">See the results</Link></p>
          <p className="hero-start"><Link className="cta" to="getting-started">Get started<Icon id="arrow" /></Link></p>
        </>}
      />
      <FeaturedLinks />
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
          <h2 id={groupId(group)}>{group}</h2>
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
      <PieceSections from={['ai', 'data', 'ui']} />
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
    <div className="page home" data-template="home">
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
