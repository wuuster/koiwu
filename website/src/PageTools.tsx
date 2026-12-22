import { useState } from 'react';
import { useAnnouncer, useBoolean, useClickOutside, useClipboard, useKeyStroke } from '@koiwu/react-hooklink';
import { track } from './analytics';
import { isComponentName } from './components';
import { isHookName } from './catalog';
import { isGuideName } from './guides';
import { metaFor, urlFor, type Route } from './seo';
import { updatedOn } from './updated';

const REPO = 'https://github.com/wuuster/koiwu';

/** The file a page's words come from, so a fix is one small pull request. */
function sourceOf(route: Route) {
  if (isHookName(route)) return 'website/src/hookNotes.ts';
  if (isComponentName(route)) return 'website/src/components.ts';
  if (isGuideName(route)) return 'website/src/guides.ts';
  return 'website/src/Home.tsx';
}

/** Where to send a link to this page, with plain addresses: no third-party scripts, so nothing tracks anyone. */
function targets(url: string, title: string) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  return [
    ['X', `https://twitter.com/intent/tweet?url=${u}&text=${t}`],
    ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${u}`],
    ['Bluesky', `https://bsky.app/intent/compose?text=${t}%20${u}`],
    ['Reddit', `https://www.reddit.com/submit?url=${u}&title=${t}`],
    ['Hacker News', `https://news.ycombinator.com/submitlink?u=${u}&t=${t}`],
  ] as const;
}

function Share({ route }: { route: Route }) {
  const open = useBoolean();
  const ref = useClickOutside<HTMLDivElement>(open.setFalse);
  const { copy, copied } = useClipboard(1800);
  const announce = useAnnouncer();
  useKeyStroke('esc', open.setFalse);
  const url = urlFor(route);
  const title = metaFor(route).title;

  async function share() {
    // Phones have a share sheet of their own; elsewhere a short list opens.
    if (matchMedia('(pointer: coarse)').matches && navigator.share) {
      track('share', { method: 'system' });
      await navigator.share({ url, title }).catch(() => {});
    } else open.toggle();
  }

  return (
    <div className="share" ref={ref}>
      <button type="button" aria-expanded={open.value} onClick={() => void share()}>Share</button>
      {open.value && (
        <ul>
          <li>
            <button type="button" onClick={async () => {
              if (await copy(url)) { announce('Link copied'); track('share', { method: 'copy' }); }
              else window.prompt('Copy this link', url);
            }}>{copied ? 'Copied' : 'Copy link'}</button>
          </li>
          {targets(url, title).map(([name, href]) => (
            <li key={name}><a href={href} target="_blank" rel="noopener noreferrer" onClick={() => track('share', { method: name })}>{name}</a></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CopyMarkdown({ route }: { route: Route }) {
  const { copy, copied } = useClipboard(1800);
  const announce = useAnnouncer();
  const [failed, setFailed] = useState(false);
  const href = import.meta.env.BASE_URL + (route || 'index') + '.md';
  return (
    <button type="button" onClick={async () => {
      const response = await fetch(href).catch(() => null);
      const ok = !!response?.ok && (await copy(await response.text()));
      setFailed(!ok);
      announce(ok ? 'Page copied as Markdown' : 'Could not copy the page');
      if (ok) track('copy', { kind: 'markdown' });
    }}>{copied ? 'Copied' : failed ? 'Copy failed' : 'Copy as Markdown'}</button>
  );
}

function Helpful({ route }: { route: Route }) {
  const [answer, setAnswer] = useState<'yes' | 'no'>();
  const issue = `${REPO}/issues/new?template=docs.yml&title=${encodeURIComponent('Docs: ' + (route || 'home'))}&page=${encodeURIComponent(urlFor(route))}`;
  return (
    <div className="helpful" role="group" aria-label="Was this page helpful?">
      <span>{answer ? 'Thanks for saying.' : 'Was this page helpful?'}</span>
      {!answer && (['yes', 'no'] as const).map((value) => (
        <button key={value} type="button" onClick={() => { setAnswer(value); track('helpful', { answer: value, page: route || 'home' }); }}>
          {value === 'yes' ? 'Yes' : 'No'}
        </button>
      ))}
      <a href={issue}>Tell us more</a>
    </div>
  );
}

export function PageTools({ route }: { route: Route }) {
  const updated = updatedOn(route);
  return (
    <div className="page-tools">
      <Helpful key={route} route={route} />
      <div className="page-actions">
        <Share key={route} route={route} />
        <CopyMarkdown key={route} route={route} />
        <a href={`${REPO}/edit/master/${sourceOf(route)}`}>Edit this page on GitHub</a>
      </div>
      {updated && <p className="updated">Last updated <time dateTime={updated}>{updated}</time></p>}
    </div>
  );
}
