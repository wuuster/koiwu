import { useSyncExternalStore } from 'react';
import { catalog, groupId, groups, names } from './catalog';
import { Icon } from './Controls';
import { FeaturedLinks } from './Directory';
import { Inline } from './Inline';
import { descriptionOf, introOf } from './library';
import { version, releaseLine } from './versions';
import { Link } from './router';
import { releaseMetrics } from './releaseMetrics';
import { HeroSlider } from './HeroSlider';
import type { Route } from './seo';
import { componentDocs, type ComponentDoc, type ComponentName, packageOfEntry } from './components';

const firstSentence = (text = '') => text.split(/(?<=\.) /)[0]!;

function NewIn() {
  return (
    <section className="new-in" aria-labelledby="new-in">
      <div className="release-art" aria-hidden="true">{releaseLine}</div>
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
          <Link to="mcp-server">Connect your AI assistant</Link>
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
          <p className="eyebrow"><i />Four React packages · 1.6 → 1.7</p>
          <h2 className="hero-title">Hooklink <em>{releaseLine}</em></h2>
          <p className="lede">Typed hooks, accessible UI and fast local data processing, with API guides for AI agents.</p>
          <div className="release-stats" role="group" aria-label="Hooklink 1.6 compared with 1.7">
            {releaseMetrics.map(({ label, change, before, after, unit, detail, page }) =>
              <Link key={label} to={page}>
                <span className="release-value">{change}<Icon id="arrow" /></span>
                <span className="release-label">{label}</span>
                <span className="release-detail">{detail}</span>
                <span className="release-bars">
                  {([['1.6', before], ['1.7', after]] as const).map(([version, value]) =>
                    <span key={version}>
                      <span>{version}</span>
                      <svg aria-hidden="true" viewBox="0 0 100 6" preserveAspectRatio="none">
                        <rect width={100 * value / before} height="6" />
                      </svg>
                      <span>{value}{unit === '¢' ? '' : ' '}{unit}</span>
                    </span>
                  )}
                </span>
              </Link>
            )}
          </div>
          <div className="hero-start">
            <Link className="cta" to="getting-started">Get started<Icon id="arrow" /></Link>
            <Link className="release-link" to="whats-new">What’s new in {releaseLine}<Icon id="arrow" /></Link>
          </div>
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
