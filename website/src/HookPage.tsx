import { useState } from 'react';
import { ApiReference } from './ApiReference';
import { catalog, groupId, names, type HookName } from './catalog';
import { ReferencePage } from './ReferencePage';
import { Inline } from './Inline';
import { introOf, noteOf } from './library';
import { notes } from './hookNotes';
import { hrefFor } from './router';
import { RestartProvider } from './restart';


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

export function HookPage({ name, group }: { name: HookName; group: string }) {
  const [run, setRun] = useState(0);
  const { Demo } = catalog[name];
  const index = names.indexOf(name);
  const previous = names[(index + names.length - 1) % names.length]!;
  const next = names[(index + 1) % names.length]!;

  return (
    <ReferencePage
      category={hrefFor() === '#' ? group : <a href={hrefFor() + '#' + groupId(group)}>{group}</a>}
      name={name}
      kind={name === 'FormPathError' ? 'class' : 'function'}
      {...notes[name]}
      previous={previous}
      next={next}
      demo={<>
        <RestartProvider value={() => setRun((n) => n + 1)}>
          <Demo key={run} />
        </RestartProvider>
        <GroupNote group={group} />
      </>}
      api={<ApiReference name={name} />}
    />
  );
}
