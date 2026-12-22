import { useSyncExternalStore } from 'react';
import { catalog, groups, hookCount, names } from './catalog';
import { Explore } from './Explore';
import { Copy, Icon } from './Controls';
import { Inline } from './Inline';
import { descriptionOf, introOf } from './library';
import { Link } from './router';
import { PACKAGE } from './seo';

const firstSentence = (text = '') => text.split(/(?<=\.) /)[0]!;

const facts = [
  'React 18 & 19',
  'TypeScript',
  'Tree-shakable',
  'SSR compatible',
  'MIT license',
];

function NewIn() {
  return (
    <section className="new-in" aria-labelledby="new-in">
      <div className="release-art" aria-hidden="true"><Icon id="link" /><span>1.2</span></div>
      <div>
        <p className="eyebrow-small">Version 1.2.0</p>
        <h2 id="new-in">Forms, data tables and charts</h2>
        <p>
          Core adds nine form hooks and <code>FormPathError</code>. The optional UI and data packages bring ready-made
          fields, charts and a table for exploring large files in the browser.
        </p>
        <p className="new-links">
          <Link to="useForm">useForm</Link>
          <Link to="components">Form components</Link>
          <Link to="data-table">Data table</Link>
          <Link to="charts">Charts</Link>
          <Link to="dashboard">Live dashboard</Link>
        </p>
      </div>
    </section>
  );
}

function Hero() {
  return (
    <section className="hero">
      <p className="eyebrow"><i />Hooklink 1.2.0 · React + TypeScript</p>
      <h1 tabIndex={-1}>Build React apps with <em>small, typed hooks</em></h1>
      <p className="lede">
        Explore {hookCount} hooks and helpers for forms, state, accessibility and browser APIs.
        Try each example live, then open its TypeScript source.
      </p>
      <div className="actions">
        <Copy label={`npm install ${PACKAGE}`} value={`npm install ${PACKAGE}`} />
        <Link className="cta" to="getting-started">Get started<Icon id="arrow" /></Link>
        <a className="cta ghost" href="#catalog">Browse hooks</a>
      </div>
      <ul className="facts">
        {facts.map((fact) => <li key={fact}>{fact}</li>)}
      </ul>
      <Explore />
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
 * The way to reach the developer. The address is put together in the browser, so it is not
 * in the HTML that scrapers read. Without JavaScript the link goes to koiwu.com instead.
 */
function Contact() {
  const email = useSyncExternalStore(noSubscription, emailAddress, () => '');
  return email ? <a href={'mailto:' + email}>{email}</a> : <a href="https://koiwu.com">Contact</a>;
}

function About() {
  return (
    <footer className="about" id="about">
      <h2>About the developer</h2>
      <p>
        <strong>Koiwu Beyan</strong>
        Senior Front-End / Full-Stack Engineer
      </p>
      <p className="links">
        <a href="https://koiwu.com">koiwu.com</a>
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
      <NewIn />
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
