import { packageVersions, releaseLine } from './versions';
import { aiGuideNames } from './aiGuides';
import { notes } from './hookNotes';
import { documentsAccessibility, type Facts, pageDescription, pageTitle } from './metaText';
import { updatedOn } from './updated';
import site from '../site.json';
import { type HookName, hookCount, names } from './catalog';
import { type ComponentName, componentDocs, isComponentName, packageOfEntry } from './components';
import { type GuideName, guides } from './guides';

/** Where the site is served. It is set in site.json, which the build reads too, so a move to its own domain is one edit. */
export const SITE_URL = site.url;
export const SITE_NAME = 'Hooklink';
export const PACKAGE = '@koiwu/react-hooklink';
/** Gives Claude Code Hooklink's docs from the hosted MCP server; nothing to install. */
export const ADD_MCP = 'claude mcp add --transport http hooklink https://hooklink.org/mcp';
export const REPOSITORY = 'https://github.com/wuuster/koiwu/tree/master/react-hooklink';
export const NPM_URL = 'https://www.npmjs.com/package/@koiwu/react-hooklink';
export const SHARE_IMAGE = { path: 'og.png', width: 1200, height: 630, alt: 'Hooklink: small, typed React hooks for state, storage, timers, the browser and accessibility' };

/** A page of the site: the home page, a hook, or the page shown for a wrong address. */
export type Route = HookName | GuideName | ComponentName | '' | '404';

interface Page {
  /** What the hook does, in a few words. It follows the name in the page title. */
  does: string;
  /** What shows under the title in search results: one sentence of 110 to 160 characters. */
  description: string;
}

// Typed by HookName, so a new hook without a description fails the type check.
export const pages: Record<HookName, Page> = {
  useBoolean: {
    does: 'toggle true/false state',
    description:
      'useBoolean is a React hook for true/false state. It returns value, setValue, setTrue, setFalse and toggle. Typed and tiny, with a live demo and API reference.',
  },
  useObjectState: {
    does: 'state for a plain object',
    description:
      'useObjectState keeps a plain object in React state and merges partial updates one level deep. Returns [state, update, reset]. Typed, with a live demo.',
  },
  useArray: {
    does: 'list state with helpers',
    description:
      'useArray manages list state in React with push, updateAt, removeAt, clear and reset helpers. A typed hook with a live example and API reference.',
  },
  useStateRef: {
    does: 'state with a fresh ref',
    description:
      'useStateRef works like useState and adds a read-only ref that holds the new value as soon as you set it, so callbacks can read it without waiting for a render.',
  },
  useResettableState: {
    does: 'useState with a reset',
    description:
      'useResettableState is useState with a way back. It returns [value, setValue, reset] so you can restore the starting value in one call. A typed React hook.',
  },
  usePrevious: {
    does: 'get the previous value',
    description:
      'usePrevious returns the value from before the latest change, or undefined before any change. A tiny typed React hook for comparing current and previous values.',
  },
  useGlobalState: {
    does: 'share state by key',
    description:
      'useGlobalState is useState shared by every component that uses the same key, with no provider or store to set up. Typed; the value lasts until reload.',
  },
  useDerivedState: {
    does: 'select from shared state',
    description:
      'useDerivedState reads a computed value from useGlobalState and re-renders only when that result changes. Selective re-rendering for shared React state.',
  },
  useStateMachine: {
    does: 'a small state machine',
    description:
      'useStateMachine is a small state machine hook for React. State changes only along the transitions you list. Returns state, send, can and reset. Fully typed.',
  },
  useLocalStorage: {
    does: 'state in localStorage',
    description:
      'useLocalStorage is a React hook that saves state in localStorage as JSON and keeps components and tabs in step. Typed and safe to render on the server.',
  },
  useSessionStorage: {
    does: 'state in sessionStorage',
    description:
      'useSessionStorage works like useLocalStorage, but the value lasts only as long as the browser tab. A typed React hook that is safe to render on the server.',
  },
  usePersistedState: {
    does: 'state in any storage',
    description:
      'usePersistedState saves React state in a storage you provide: anything with getItem, setItem and removeItem that works without waiting. Typed, with a live demo.',
  },
  useURLState: {
    does: 'state in a query parameter',
    description:
      'useURLState keeps React state in a query parameter such as ?tab=billing, so it can be shared as a link. Returns [value, setValue, remove]. Typed, with a demo.',
  },
  useCookie: {
    does: 'read, set and remove a cookie',
    description:
      'useCookie reads, sets and removes a cookie in React, with maxAge, path, domain, sameSite and secure options. Updates every component that uses it. Typed hook.',
  },
  useDebounce: {
    does: 'debounce a value',
    description:
      'useDebounce returns a React value once it has stopped changing for a given delay, handy for search boxes and inputs. A typed hook with a live demo and API.',
  },
  useThrottle: {
    does: 'throttle a value',
    description:
      'useThrottle follows a React value but changes at most once per interval, and the latest value always arrives. A typed hook with a live demo and API reference.',
  },
  useTimeout: {
    does: 'run a function after a delay',
    description:
      'useTimeout runs a function once after a delay in React. Pass null to cancel it, and a new callback will not restart the timer. A typed hook with a live demo.',
  },
  useInterval: {
    does: 'run a function repeatedly',
    description:
      'useInterval runs a function repeatedly in React and pauses when you pass null. A typed setInterval hook with a live demo and an API reference.',
  },
  useEventCallback: {
    does: 'stable event callback',
    description:
      'useEventCallback gives a React function a stable identity that always sees the latest props and state, so handlers and effects avoid stale closures.',
  },
  useElement: {
    does: 'keep a DOM node in state',
    description:
      'useElement is a callback ref that keeps a DOM node in React state, so your component knows when the node appears. Works with the other Hooklink DOM hooks.',
  },
  useElementSize: {
    does: 'measure an element',
    description:
      'useElementSize measures an element in React and keeps its width and height up to date. Returns ref, width and height, border included. A typed hook with a demo.',
  },
  useWindowSize: {
    does: 'track the window size',
    description:
      'useWindowSize returns the browser window width and height in React and updates when the window is resized. A typed hook that is safe to render on the server.',
  },
  useEventListener: {
    does: 'manage event listeners',
    description:
      'useEventListener adds a DOM event listener in React and removes it for you. Listen on the window or any element, with the usual addEventListener options.',
  },
  useClickOutside: {
    does: 'detect outside clicks',
    description:
      'useClickOutside calls a function when the user presses outside an element in React, which is handy for closing menus, popovers and dropdowns. A typed hook.',
  },
  useKeyStroke: {
    does: 'keyboard shortcuts',
    description:
      'useKeyStroke runs a function when a key or combination is pressed in React, such as esc, ctrl+k or mod+s. Keyboard shortcuts as a small typed hook.',
  },
  useScroll: {
    does: 'track scroll position',
    description:
      'useScroll tracks the scroll position of the page or of an element in React, updating at most every 100 ms by default. A typed hook with a live demo.',
  },
  useIntersectionObserver: {
    does: 'element in view',
    description:
      'useIntersectionObserver tells you whether an element is in view in React. Returns ref, isIntersecting and the latest entry, with root, rootMargin and threshold.',
  },
  useMediaQuery: {
    does: 'match a CSS media query',
    description:
      'useMediaQuery reports whether a CSS media query matches in React, with an optional answer for server rendering. A typed hook for responsive logic.',
  },
  useClipboard: {
    does: 'copy text to the clipboard',
    description:
      'useClipboard copies text to the clipboard in React and tells you whether it worked. Returns copy, copied and error. A typed hook with a live demo.',
  },
  useIdle: {
    does: 'detect user inactivity',
    description:
      'useIdle returns true once the user has done nothing for a set time, one minute by default. A typed React hook for idle detection and inactivity timeouts.',
  },
  useOnlineStatus: {
    does: 'detect online and offline',
    description:
      'useOnlineStatus tells you whether the browser believes it is online in React. A small typed hook for offline banners and connection-aware interfaces.',
  },
  usePageVisibility: {
    does: 'detect a hidden tab',
    description:
      'usePageVisibility returns false while the browser tab is hidden, so you can pause work in React until the user comes back. A tiny typed hook with a live demo.',
  },
  useReducedMotion: {
    does: 'respect reduced motion',
    description:
      'useReducedMotion tells a React component when the user has asked for less motion, so you can skip animations. Typed and safe to render on the server.',
  },
  useScrollLock: {
    does: 'lock page scrolling',
    description:
      'useScrollLock stops the page scrolling behind a modal or drawer in React, without the layout jumping sideways when the scrollbar goes. Typed, with a live demo.',
  },
  useRestoreFocus: {
    does: 'return focus when closing',
    description:
      'useRestoreFocus gives focus back to the element that had it before a dialog or menu opened, once it closes. A typed React hook with a live demo.',
  },
  useFocusTrap: {
    does: 'keep Tab inside a dialog',
    description:
      'useFocusTrap keeps Tab and Shift+Tab inside a React element, such as a custom modal, and returns focus when it closes. Typed, with a live demo.',
  },
  useInert: {
    does: 'make the background inert',
    description:
      'useInert makes everything outside a React modal unreachable by pointer, keyboard and screen reader, using the inert attribute. A typed hook with a live demo.',
  },
  useAnnouncer: {
    does: 'announce to screen readers',
    description:
      'useAnnouncer tells screen readers about a change, such as "3 results" or "Saved", without moving focus. A typed React hook for live regions, with a live demo.',
  },
  useRovingTabIndex: {
    does: 'one Tab stop per group',
    description:
      'useRovingTabIndex gives a toolbar, tab list or menu one Tab stop, with the arrow keys moving between items. A typed React hook with a live demo.',
  },
  useFocusVisible: {
    does: 'check if a focus ring shows',
    description:
      'useFocusVisible tells you whether the browser would show a focus ring on an element, for hints and rings that CSS :focus-visible cannot draw. A typed hook.',
  },
  useForm: {
    does: 'manage form state and validation',
    description:
      'useForm is a React hook for forms with your own markup. Learn typed paths, per-field or schema validation and async submission in a live example.',
  },
  useField: {
    does: 'bind one input to a form',
    description:
      'useField reads and updates one field of a useForm form, so typing re-renders only that input. It returns props, error, touched, dirty and setValue.',
  },
  useFieldArray: {
    does: 'edit a list of form items',
    description:
      'useFieldArray manages a list inside a useForm form, with append, remove, move and swap. Each item keeps a stable key, and messages follow their items.',
  },
  useWatch: {
    does: 'follow a form value',
    description:
      'useWatch reads one value, or the whole form, from useForm and renders again only when that value changes. A typed hook with a live demo.',
  },
  useFormState: {
    does: 'show form-wide state',
    description:
      'useFormState gives a component the form-wide errors, submitting state and form error without rendering on every keystroke. A typed hook with a live demo.',
  },
  useValidation: {
    does: 'check one value, sync or async',
    description:
      'useValidation checks one value without a form. A sync check answers in the same render, and an async check waits, aborts on change and is never shown stale.',
  },
  useDirtyState: {
    does: 'track unsaved changes',
    description:
      'useDirtyState tells you if a value changed since it was saved, compares by content, can warn before leaving, and markClean keeps edits made mid-save.',
  },
  useAutoSave: {
    does: 'save a value after typing stops',
    description:
      'useAutoSave schedules saves after typing stops. Learn how to pause automatic saves, prevent overlapping requests and trigger a manual save with flush().',
  },
  useMultiStepForm: {
    does: 'step through a form',
    description:
      'useMultiStepForm tracks the position in a form with steps and checks a step before leaving it. Back is instant, and going forward checks every step on the way.',
  },
  FormPathError: {
    does: 'error for an unsafe path',
    description:
      'FormPathError is thrown when a form path is empty, too long or too deep, or names __proto__, constructor or prototype, so no path can write somewhere unsafe.',
  },
  useAsync: {
    does: 'async tasks with loading state',
    description:
      'useAsync runs an async task on mount and when its dependencies change, aborts outdated runs, and returns data, error, loading and reload. A typed React hook.',
  },
  useAsyncReducer: {
    does: 'async useReducer',
    description:
      'useAsyncReducer is useReducer with an async dispatch: pass an async function that can dispatch more actions and read the latest state. A typed React hook.',
  },
  createReducerHook: {
    does: 'build reducer hooks',
    description:
      'createReducerHook builds a typed reducer hook for React from plain functions. Each function takes the state first, and the rest become typed action arguments.',
  },
  createStrictContext: {
    does: 'a strict context',
    description:
      'createStrictContext makes a React context whose hook throws a clear error when the provider is missing. Returns [Provider, useValue], fully typed.',
  },
  createSelectableContext: {
    does: 'selector context',
    description:
      'createSelectableContext makes a React context whose consumers re-render only when the part they select changes. Typed, with support for custom equality.',
  },
};

const count = hookCount;

const home = {
  title: `Hooklink ${releaseLine}: React hooks, forms, data and AI tools`,
  description: `Try ${count} typed React hooks and helpers with live examples. Explore Hooklink ${releaseLine} forms, accessible components, data tables and charts with TypeScript code.`,
};

const missing = {
  title: 'Page not found · Hooklink',
  description: 'This page does not exist. Browse the Hooklink React hooks from the home page.',
};

/** Name the public API accurately in search results. */
const kind = (name: string) => name === 'FormPathError' ? 'class' : name.startsWith('use') ? 'React hook' : 'React helper';

/** Which package a page belongs to. It names the page's title and picks its version and llms file. */
export function packageOf(route: Route): 'core' | 'ui' | 'data' | 'ai' | '' {
  if (route === 'ecosystem') return '';
  if ((aiGuideNames as string[]).includes(route)) return 'ai';
  if (isComponentName(route)) return packageOfEntry(componentDocs[route].entry);
  if (route === 'data-engine' || route === 'open-large-csv') return 'data';
  if (['components', 'data-table', 'charts', 'dashboard'].includes(route)) return 'ui';
  return route ? 'core' : '';
}

const PACKAGE_NAMES = { core: 'Core', ui: 'UI', data: 'Data', ai: 'AI' } as const;

/** What a page is called and said to do, before it is shaped for search. */
function source(route: Exclude<Route, '' | '404'>): { name: string; does: string; heading: string; description: string; facts: Facts } {
  if (route in guides) {
    const guide = guides[route as GuideName];
    const text = JSON.stringify(guide);
    return {
      name: guide.title, does: guide.does, heading: `${guide.title}: ${guide.does}`, description: guide.description,
      facts: { noun: 'guide', typescript: /TypeScript|\.tsx\b|from '@koiwu/.test(text), accessibility: route !== 'versions' && documentsAccessibility(text) },
    };
  }
  if (isComponentName(route)) {
    const doc = componentDocs[route];
    return {
      name: route, does: doc.does, heading: `${route}: ${doc.does}`, description: doc.description,
      facts: { noun: /^(use|from)[A-Z]/.test(route) ? (route.startsWith('use') ? 'hook' : 'helper') : 'component', typescript: true, accessibility: documentsAccessibility(JSON.stringify(doc)) },
    };
  }
  const { does, description } = pages[route as HookName];
  return {
    name: route, does, heading: `${route} ${kind(route)}: ${does}`, description,
    facts: { noun: route.startsWith('use') ? 'hook' : 'helper', typescript: true, accessibility: documentsAccessibility(description + JSON.stringify(notes[route as HookName])) },
  };
}

export function metaFor(route: Route) {
  if (route === '') return home;
  if (route === '404') return missing;
  const page = source(route);
  const pkg = packageOf(route);
  return {
    title: pkg ? pageTitle(page.name, page.does, PACKAGE_NAMES[pkg]) : `${SITE_NAME} ${page.name} | ${page.does}`,
    description: pageDescription(page.description, page.facts),
  };
}

/** The words on a page's share picture. They are not shortened for search, so the pictures stay as they were. */
export function cardFor(route: Route) {
  if (route === '' || route === '404') return { heading: metaFor(route).title.split(' | ')[0]!, line: metaFor(route).description };
  const { heading, description } = source(route);
  return { heading, line: description };
}

export const urlFor = (route: Route) => SITE_URL + (route && route !== '404' ? route + '/' : '');
/** Every page has a picture of its own, drawn at build time by scripts/og.mjs. */
export const shareImageFor = (route: Route) => SITE_URL + (route && route !== '404' ? `og/${route}.png` : SHARE_IMAGE.path);

export const escapeHtml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** The data search engines read about a page, as JSON-LD. */
function structuredData(route: Route): object[] {
  const author = {
    '@type': 'Person',
    name: 'Koiwu Beyan',
    jobTitle: 'Senior Full-Stack Engineer · Frontend & AI Platforms',
    url: 'https://koiwu.com',
    sameAs: ['https://github.com/wuuster', 'https://www.linkedin.com/in/koiwubeyan'],
  };
  const library = {
    '@type': 'SoftwareSourceCode',
    '@id': SITE_URL + '#library',
    name: PACKAGE,
    description: 'Typed React hooks and helpers for state, forms, accessibility, browser APIs, timers, async work and context.',
    url: SITE_URL,
    codeRepository: REPOSITORY,
    programmingLanguage: 'TypeScript',
    runtimePlatform: 'React',
    license: 'https://opensource.org/license/mit',
    author,
  };

  if (route === '') {
    return [
      { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: SITE_URL, description: home.description },
      { '@context': 'https://schema.org', ...library },
    ];
  }
  if (route === '404') return [];

  const { title, description } = metaFor(route);
  const pkg = packageOf(route);
  const entry = isComponentName(route) ? componentDocs[route].entry : undefined;
  const parent = entry && ({ forms: 'components', table: 'data-table', charts: 'charts', data: 'data-engine', ai: 'ai', aiHooks: 'ai', aiData: 'ai' } as const)[entry];
  const crumb = (position: number, name: string, page: Route) => ({
    '@type': 'ListItem', position, name, item: urlFor(page),
  });
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: title,
      description,
      url: urlFor(route),
      mainEntityOfPage: urlFor(route),
      image: shareImageFor(route),
      ...(updatedOn(route) ? { dateModified: updatedOn(route) } : {}),
      // The version of the package this page belongs to, from that package's package.json.
      ...(pkg ? { version: packageVersions[pkg] } : {}),
      inLanguage: 'en',
      about: entry
        ? { '@type': 'SoftwareSourceCode', name: PACKAGE + '-' + packageOfEntry(entry), programmingLanguage: 'TypeScript' }
        : { '@id': SITE_URL + '#library' },
      isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE_URL },
      author,
      publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL, logo: { '@type': 'ImageObject', url: SITE_URL + 'apple-touch-icon.png' } },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        crumb(1, SITE_NAME, ''),
        ...(parent ? [crumb(2, guides[parent].title, parent)] : []),
        crumb(parent ? 3 : 2, route in guides ? guides[route as GuideName].title : route, route),
      ],
    },
  ];
}

/** Everything that belongs in the `<head>` of a page, apart from the title. */
export function headTags(route: Route) {
  const { title, description } = metaFor(route);
  const url = urlFor(route);
  const tags: string[] = [
    `<meta name="description" content="${escapeHtml(description)}">`,
    '<meta name="author" content="Koiwu Beyan">',
    // A preview build is for review only, so none of its pages may be listed.
    import.meta.env.VITE_PREVIEW ? '<meta name="robots" content="noindex, nofollow">'
      : route === '404' ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">',
    ...(route === '404' ? [] : [`<link rel="canonical" href="${url}">`, `<link rel="alternate" type="text/markdown" href="${SITE_URL}${route || 'index'}.md">`]),
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:type" content="${route === '' || route === '404' ? 'website' : 'article'}">`,
    `<meta property="og:locale" content="en_US">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${shareImageFor(route)}">`,
    `<meta property="og:image:width" content="${SHARE_IMAGE.width}">`,
    `<meta property="og:image:height" content="${SHARE_IMAGE.height}">`,
    `<meta property="og:image:alt" content="${escapeHtml(route && route !== '404' ? title : SHARE_IMAGE.alt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    `<meta name="twitter:image" content="${shareImageFor(route)}">`,
    `<meta name="twitter:image:alt" content="${escapeHtml(route && route !== '404' ? title : SHARE_IMAGE.alt)}">`,
  ];
  for (const data of structuredData(route)) {
    // A "<" inside the data could end the script early.
    tags.push(`<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`);
  }
  return tags.map((tag) => tag.replace(/^<(\w+)/, '<$1 data-hooklink-meta')).join('\n');
}

/** Use the same metadata for direct visits, client navigation and back/forward. */
export function showMeta(route: Route) {
  document.title = metaFor(route).title;
  const template = document.createElement('template');
  template.innerHTML = headTags(route);
  document.head.querySelectorAll('[data-hooklink-meta]').forEach((node) => node.remove());
  document.head.append(...Array.from(template.content.children));
}
