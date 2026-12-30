import site from '../site.json';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  useAnnouncer,
  useBoolean,
  useEventListener,
  useFocusTrap,
  useInert,
  useKeyStroke,
  useMediaQuery,
  useRestoreFocus,
  useScrollLock,
} from '@koiwu/react-hooklink';
import { isPublished } from './analytics';
import { Appearance } from './Appearance';
import { ASK_URL } from './ask';
import { catalog, isHookName, names } from './catalog';
import { ComponentPage } from './ComponentPage';
import { isComponentName } from './components';
import { Copy, Icon, McpCopy } from './Controls';
import { GuidePage } from './GuidePage';
import { isGuideName } from './guides';
import { Home, NotFound } from './Home';
import { PageTools } from './PageTools';
import { HookPage } from './HookPage';
import { version } from './library';
import { go, Link, openOldLink, useRoute } from './router';
import { ADD_MCP, metaFor, NPM_URL, PACKAGE, REPOSITORY, showMeta, type Route } from './seo';
import { Search } from './Search';
import { Sidebar, packageFor } from './Sidebar';
import { countView } from './visits';

/** Loaded when someone first asks, since most visitors don't. */
const AskPanel = lazy(() => import('./AskPanel'));

/** `route` is the page to draw on a server, which has no address to read it from. */
export function App({ route: onServer }: { route?: Route }) {
  const route = useRoute(onServer);
  const menu = useBoolean();
  const search = useBoolean();
  // Kept once it has been opened, so that closing the panel doesn't lose the chat.
  const [asking, setAsking] = useState<{ open: boolean; question: string }>();
  const openAsk = (question = '') => { menu.setFalse(); search.setFalse(); setAsking({ open: true, question }); };
  const current = isHookName(route) ? route : undefined;

  const announce = useAnnouncer();
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  // The page changes without a reload, so say so: announce the new page and move focus to its heading.
  useEffect(() => {
    showMeta(route);
    menu.setFalse();
    if (first.current) {
      first.current = false;
      return;
    }
    announce(metaFor(route).title.split(' | ')[0]!);
    // Let drawer cleanup remove inert and restore its opener before focusing the new page.
    const frame = requestAnimationFrame(() => {
      mainRef.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setFalse and announce never change meaning
  }, [route]);

  useEffect(() => {
    if (!site.visits || !isPublished()) return;
    // In a moment, so that an old link, which moves to its page at once, is one view and not two.
    const soon = setTimeout(() => void countView(site.visits, route));
    return () => clearTimeout(soon);
  }, [route]);

  // On a phone the hook list is a drawer: it traps focus, hides the page behind it, stops the page scrolling and gives focus back.
  const narrow = useMediaQuery('(max-width: 860px)');
  const drawer = narrow && menu.value;
  const trapRef = useFocusTrap<HTMLElement>(drawer);
  const inertRef = useInert<HTMLElement>(drawer);
  useScrollLock(drawer);
  useRestoreFocus(drawer);
  const drawerRef = (node: HTMLElement | null) => {
    trapRef(node);
    inertRef(node);
  };
  useEffect(openOldLink, []);
  useEventListener('hashchange', openOldLink);
  useKeyStroke('esc', menu.setFalse);

  // Left and right move between hooks, unless something else wants the keys.
  useEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.defaultPrevented) return;
    // An open modal owns the keyboard: its own arrow and Escape keys must not move the page.
    if ((e.target as HTMLElement).closest('dialog, [aria-modal="true"], #hooks, .appearance')) return;
    if ((e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true],pre')) {
      if (e.key === 'Escape') (e.target as HTMLElement).blur();
      return;
    }
    if (current && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      const step = e.key === 'ArrowRight' ? 1 : -1;
      go(names[(names.indexOf(current) + step + names.length) % names.length]!);
    }
  });

  // The header offers the package the page belongs to.
  const installed = PACKAGE + { Core: '', AI: '-ai', Data: '-data', UI: '-ui' }[packageFor(route)];

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.querySelector<HTMLElement>('h1')?.focus(); }}>Skip to content</a>
      <header>
        <div className="header-inner">
          <button className="menu-button" aria-expanded={menu.value} aria-controls="hooks" onClick={menu.toggle}>
            <Icon id="menu" />
            <span className="sr">Documentation menu</span>
          </button>
          <Link className="brand" to="" aria-label={`Hooklink ${version} home`}><Icon id="link" /><span>Hooklink <sup>{version}</sup></span></Link>
          <a className="link" href={REPOSITORY}>GitHub</a>
          <a className="link" href={NPM_URL}>npm</a>
          <Copy label={`npm i ${installed}`} value={`npm i ${installed}`} />
          <McpCopy command={ADD_MCP} />
          {ASK_URL && <button className="ask-button" aria-haspopup="dialog" onClick={() => openAsk()}><Icon id="ask" />Ask</button>}
          <button className="mobile-find" aria-label="Search documentation" onClick={search.setTrue}><Icon id="search" /></button>
          <Appearance />
        </div>
      </header>
      <Search open={search.value} onOpen={() => { menu.setFalse(); search.setTrue(); }} onClose={search.setFalse} onAsk={ASK_URL ? openAsk : undefined} />
      {asking && <Suspense><AskPanel open={asking.open} asked={asking.question} route={route} onClose={() => setAsking({ open: false, question: '' })} /></Suspense>}
      <div className="layout">
        <Sidebar find={() => { menu.setFalse(); search.setTrue(); }} route={route} open={menu.value} modal={drawer} asideRef={drawerRef} onClose={menu.setFalse} />
        <main id="main" ref={mainRef}>
          {current ? (
            <HookPage key={current} name={current} group={catalog[current].group} />
          ) : isComponentName(route) ? (
            <ComponentPage key={route} name={route} />
          ) : isGuideName(route) ? (
            <GuidePage key={route} name={route} />
          ) : route === '404' ? (
            <NotFound />
          ) : (
            <Home />
          )}
          {route !== '404' && <PageTools route={route} />}
          <footer className="docs-footer">
            <a href={import.meta.env.BASE_URL + 'llms.txt'}>llms.txt</a>
            <Link to="versions">Versions</Link>
            <Link to="ecosystem">Ecosystem</Link>
            <Link to="contribute">Contribute</Link>
            <Link to="privacy">Privacy</Link>
            <a href="https://github.com/wuuster/koiwu">Star on GitHub</a>
            <a href={'https://github.com/wuuster/koiwu/' + (site.discussions ? 'discussions' : 'issues')}>
              {site.discussions ? 'GitHub Discussions' : 'GitHub feedback'}
            </a>
          </footer>
        </main>
      </div>
    </>
  );
}
