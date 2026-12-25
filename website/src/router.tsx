import { type AnchorHTMLAttributes, useSyncExternalStore } from 'react';
import { countPage } from './analytics';
import { isHookName } from './catalog';
import { isComponentName } from './components';
import { isGuideName } from './guides';
import { metaFor, type Route } from './seo';

/** Where the site lives: `/` once published, `/` while developing, `./` in the single file. */
const base = import.meta.env.BASE_URL;

// Without a server, as in the single-file build, there is nothing to answer other addresses, so a # does the job.
const inHash = () => base === './' || (typeof location !== 'undefined' && location.protocol === 'file:');

/** The address of a hook's page, or of the home page when no name is given. */
export const hrefFor = (route: Route = '') => (inHash() ? '#' + route : base + (route ? route + '/' : ''));

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  window.addEventListener('hashchange', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
    window.removeEventListener('hashchange', listener);
  };
}

/** The page the address names. An address that names nothing is the home page only at the site's root. */
function fromLocation(): Route {
  if (inHash()) {
    const name = location.hash.slice(1);
    return isHookName(name) || isGuideName(name) || isComponentName(name) ? name : '';
  }
  const name = location.pathname.slice(base.length).replace(/\/+$/, '');
  if (isHookName(name) || isGuideName(name) || isComponentName(name)) return name;
  return name === '' || name === 'index.html' ? '' : '404';
}

/** The page being shown. A server has no address, so it is told which page to draw. */
export const useRoute = (onServer: Route = '') =>
  useSyncExternalStore(subscribe, fromLocation, () => (typeof location === 'undefined' ? onServer : fromLocation()));

/** Moves to a page without reloading. The title changes first, so tools that watch the address see the new one. */
export function go(route: Route, section?: string) {
  if (inHash()) {
    location.hash = route;
  } else {
    document.title = metaFor(route).title;
    history.pushState(section ? { section } : null, '', hrefFor(route));
    notify();
    countPage();
  }
  window.scrollTo(0, 0);
}

/** Links shared before the pages had addresses of their own look like `/#useDebounce`. Moves them to the new address. */
export function openOldLink() {
  if (inHash()) return;
  const name = location.hash.slice(1);
  if (!isHookName(name) && !isGuideName(name) && !isComponentName(name)) return;
  history.replaceState(null, '', hrefFor(name));
  notify();
  window.scrollTo(0, 0);
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to?: Route; section?: string };

/** A real link, so it can be crawled, opened in a new tab and shared, that changes page without a reload. */
export function Link({ to = '', section, onClick, children, ...rest }: LinkProps) {
  return (
    <a
      {...rest}
      href={hrefFor(to)}
      onClick={(event) => {
        onClick?.(event);
        const plain = !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
        if (event.defaultPrevented || event.button !== 0 || !plain || inHash()) return;
        event.preventDefault();
        go(to, section);
      }}
    >
      {children}
    </a>
  );
}
