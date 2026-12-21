import { useState } from 'react';
import { ApiReference } from './ApiReference';
import { catalog, names, type HookName } from './catalog';
import { Icon } from './Controls';
import { Inline } from './Inline';
import { introOf, noteOf } from './library';
import { notes } from './hookNotes';
import { RestartProvider } from './restart';
import { Link } from './router';

/**
 * What the README says to everyone who uses a group of hooks: the advice that opens it, in bold,
 * and the note that closes it. Only the accessibility group has either today.
 */
function GroupNote({ group }: { group: string }) {
  const paragraphs = [...introOf(group).filter((paragraph) => paragraph.startsWith('**')), ...noteOf(group)];
  if (!paragraphs.length) return null;

  return (
    <section className="note">
      <h2>{group} hooks</h2>
      {paragraphs.map((paragraph) => (
        <p key={paragraph}><Inline text={paragraph} /></p>
      ))}
    </section>
  );
}

/** When to reach for the hook, what to know first, and where to look next. */
function Guidance({ name }: { name: HookName }) {
  const { since, when, notes: points, related } = notes[name];
  return (
    <section className="guidance" aria-labelledby="guidance">
      <h2 id="guidance">When to use it</h2>
      <p className="since">Added in <Link to="changelog">{since}</Link></p>
      <p><Inline text={when} /></p>
      <h3>Good to know</h3>
      <ul>{points.map((point) => <li key={point}><Inline text={point} /></li>)}</ul>
      <h3>See also</h3>
      <p className="related">{related.map((other) => <Link key={other} to={other}>{other}</Link>)}</p>
    </section>
  );
}

export function HookPage({ name, group }: { name: HookName; group: string }) {
  const [run, setRun] = useState(0);
  const { Demo } = catalog[name];
  const index = names.indexOf(name);
  const previous = names[(index + names.length - 1) % names.length]!;
  const next = names[(index + 1) % names.length]!;

  return (
    <div className="page">
      <div className="category">{group}</div>
      <h1 tabIndex={-1}>{name}{name !== 'FormPathError' && <span>()</span>}</h1>
      <nav className="section-links" aria-label="On this page">
        <a href="#demo">Live demo</a>
        <a href="#guidance">When to use it</a>
        <a href="#api">API reference</a>
      </nav>
      <RestartProvider value={() => setRun((n) => n + 1)}>
        <Demo key={run} />
      </RestartProvider>
      <GroupNote group={group} />
      <Guidance name={name} />
      <ApiReference name={name} />
      <nav className="pager" aria-label="Previous and next hook">
        <Link to={previous}><Icon id="arrow" />{previous}</Link>
        <Link to={next}>{next}<Icon id="arrow" /></Link>
      </nav>
    </div>
  );
}
