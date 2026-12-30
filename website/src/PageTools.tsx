import { useId, useRef, useState } from 'react';
import { useAnnouncer, useBoolean, useClickOutside, useClipboard } from '@koiwu/react-hooklink';
import { track } from './analytics';
import { isComponentName } from './components';
import { isHookName } from './catalog';
import { isGuideName } from './guides';
import { toolGuideNames } from './toolGuides';
import { metaFor, urlFor, type Route } from './seo';
import { updatedOn } from './updated';
import { learn } from './learn';
import { newGuides } from './newGuides';
import { Icon } from './Controls';

const REPO = 'https://github.com/wuuster/koiwu';

/** The file a page's words come from, so a fix is one small pull request. */
function sourceOf(route: Route) {
  if (isHookName(route)) return 'website/src/hookNotes.ts';
  if (isComponentName(route)) return 'website/src/components.ts';
  if (route === 'changelog') return 'website/src/changelog.ts';
  if (route === 'ecosystem') return 'website/src/ecosystem.ts';
  if (Object.hasOwn(learn, route)) return 'website/src/learn.ts';
  if (Object.hasOwn(newGuides, route)) return 'website/src/newGuides.ts';
  if ((toolGuideNames as string[]).includes(route)) return 'website/src/toolGuides.ts';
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
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const url = urlFor(route);
  const title = metaFor(route).title;

  return (
    <div className="share" ref={ref}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) open.setFalse(); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open.value) {
          event.preventDefault();
          event.stopPropagation();
          open.setFalse();
          trigger.current?.focus();
        }
      }}>
      <button className="page-action" type="button" ref={trigger} aria-expanded={open.value} aria-controls={listId} onClick={open.toggle}>
        <Icon id="share" />Share page<Icon id="down" />
      </button>
      {open.value && (
        <ul id={listId} aria-label="Share this page">
          <li>
            <button type="button" onClick={async () => {
              if (await copy(url)) { announce('Link copied'); track('share', { method: 'copy' }); }
              else window.prompt('Copy this link', url);
            }}><Icon id={copied ? 'check' : 'link'} />{copied ? 'Link copied' : 'Copy link'}</button>
          </li>
          {targets(url, title).map(([name, href]) => (
            <li key={name}><a href={href} target="_blank" rel="noopener noreferrer" onClick={() => track('share', { method: name })}><span>{name}</span><Icon id="external" /></a></li>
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
    <button className="page-action" type="button" title="Copy this page as Markdown" onClick={async () => {
      const response = await fetch(href).catch(() => null);
      const ok = !!response?.ok && (await copy(await response.text()));
      setFailed(!ok);
      announce(ok ? 'Page copied as Markdown' : 'Could not copy the page');
      if (ok) track('copy', { kind: 'markdown' });
    }}><Icon id={copied ? 'check' : 'copy'} />{copied ? 'Copied' : failed ? 'Copy failed' : 'Copy Markdown'}</button>
  );
}

function Helpful({ route }: { route: Route }) {
  const [answer, setAnswer] = useState<'yes' | 'no'>();
  const issue = `${REPO}/issues/new?template=docs.yml&title=${encodeURIComponent('Docs: ' + (route || 'home'))}&page=${encodeURIComponent(urlFor(route))}`;
  return (
    <div className="helpful" role="group" aria-label="Was this page helpful?">
      <span>{answer ? 'Thanks for saying.' : 'Was this page helpful?'}</span>
      {!answer && (['yes', 'no'] as const).map((value) => (
        <button key={value} type="button" className={value} aria-label={value === 'yes' ? 'Yes' : 'No'} title={value === 'yes' ? 'Yes' : 'No'} onClick={() => { setAnswer(value); track('helpful', { answer: value, page: route || 'home' }); }}>
          <Icon id={value === 'yes' ? 'check' : 'close'} />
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
      <div className="page-actions" role="group" aria-label="Page actions">
        <Share key={'share:' + route} route={route} />
        <CopyMarkdown key={'markdown:' + route} route={route} />
        <a className="page-action" href={import.meta.env.BASE_URL + (route || 'index') + '.md'} download>
          <Icon id="download" />Download Markdown
        </a>
        <a className="page-action" href={`${REPO}/edit/master/${sourceOf(route)}`}>
          <Icon id="edit" />Edit on GitHub
        </a>
      </div>
      {(route !== '' || updated) && <div className="maintainer">
        {route !== '' && <>
          <p>
            Created and maintained by <a href="https://koiwu.com">Koiwu Beyan</a> |{' '}
            <a href="https://github.com/wuuster">GitHub</a> | <a href="https://www.linkedin.com/in/koiwubeyan">LinkedIn</a>
          </p>
          <p className="maintainer-role">Senior Full-Stack Engineer · Frontend &amp; AI Platforms</p>
        </>}
        {updated && <p className="updated">Last updated <time dateTime={updated}>{updated}</time></p>}
      </div>}
    </div>
  );
}
