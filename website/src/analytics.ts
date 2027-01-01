import { SITE_URL } from './seo';

/** The Google Analytics 4 measurement ID. Leave it empty to switch analytics off. */
const MEASUREMENT_ID = 'G-EE2PC1GP6M';

/** Only the published site is counted, so local runs, previews and copies of the single file are not. */
const HOSTS = [new URL(SITE_URL).hostname];
export const isPublished = () => HOSTS.includes(location.hostname);

declare global {
  interface Window {
    dataLayer: unknown[];
  }
}

/**
 * Loads Google Analytics on the published site, unless the browser asks not to be tracked.
 *
 * Pages are counted when they load. Moving between hooks changes the address
 * without a reload, which Analytics counts through "Page changes based on
 * browser history events" under Enhanced measurement, on by default.
 */
export function startAnalytics() {
  if (!MEASUREMENT_ID || !isPublished()) return;
  const { doNotTrack, globalPrivacyControl } = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (doNotTrack === '1' || globalPrivacyControl) return;

  window.dataLayer ||= [];
  // The tag reads the `arguments` object itself, so an array would not do.
  function gtag(..._: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments);
  }
  gtag('js', new Date());
  gtag('config', MEASUREMENT_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.append(script);
  watchClicks();
}

type EventName = 'copy' | 'copy_install' | 'copy_mcp' | 'share' | 'helpful' | 'npm_click' | 'github_click' | 'demo_interact';

/** Counts something a visitor did. Nothing is sent unless analytics started on this page. */
export function track(name: EventName, params: Record<string, string> = {}) {
  if (typeof window === 'undefined' || !window.dataLayer) return;
  function gtag(..._: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments);
  }
  gtag('event', name, params);
}

/** The page an event came from, such as `useDebounce`. */
const docPage = () => location.pathname.split('/').filter(Boolean).join('/') || 'home';

/** Counts a copy by what was copied. Only the packages named in an install command are sent, never the copied text. */
export function trackCopy(value: string) {
  const text = value.trim();
  if (/^claude mcp add\b/.test(text)) return track('copy_mcp', { doc_page: docPage() });
  if (/^(?:npm (?:i|install|add)|(?:pnpm|yarn|bun) add)\s/.test(text)) {
    const packages = [...new Set(text.match(/@koiwu\/[\w-]+/g) ?? [])].join(',');
    return track('copy_install', { doc_page: docPage(), package_name: packages || 'other' });
  }
  track('copy', { kind: 'snippet', doc_page: docPage() });
}

/** Demos already counted, so one visitor trying one demo is one event until the page is reloaded. */
const tried = new Set<string>();

/** Counts links to npm and the repository, and the first use of each page's demo. */
function watchClicks() {
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest('a');
    if (link) {
      const { hostname, pathname } = link;
      if (hostname === 'www.npmjs.com' && pathname.startsWith('/package/@koiwu/')) {
        track('npm_click', { doc_page: docPage(), package_name: pathname.slice('/package/'.length) });
      } else if (hostname === 'github.com' && pathname.startsWith('/wuuster/koiwu')) {
        track('github_click', { doc_page: docPage() });
      }
    }
    countDemo(event.target);
  }, true);
  document.addEventListener('input', (event) => {
    if (event.target instanceof Element) countDemo(event.target);
  }, true);
}

function countDemo(target: Element) {
  const page = docPage();
  // The toolbar is for reading the code; using what is below it is trying the demo.
  if (tried.has(page) || !target.closest('#demo, .lab') || target.closest('[data-demo-toolbar]')) return;
  tried.add(page);
  track('demo_interact', { doc_page: page });
}
