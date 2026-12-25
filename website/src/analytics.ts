import { SITE_URL } from './seo';

/** The Google Analytics 4 measurement ID. Leave it empty to switch Google Analytics off. */
const MEASUREMENT_ID = 'G-EE2PC1GP6M';

/**
 * Where Hooklink's own counter, hosted/counter, receives page views and events. Leave it empty to switch it off.
 * Unlike Google Analytics, its numbers can be read within seconds. hosted/README.md says what it keeps.
 */
const COUNTER_URL = 'https://hooklink.org/e';

/** Only the published site is counted, so local runs, previews and copies of the single file are not. */
const HOSTS = [new URL(SITE_URL).hostname];

type EventName = 'copy' | 'share' | 'helpful' | 'search';

declare global {
  interface Window {
    dataLayer: unknown[];
  }
}

let counting = false;
let lastPage = '';

/** The published site, in a browser that has not asked not to be tracked. */
function allowed() {
  if (!HOSTS.includes(location.hostname)) return false;
  const { doNotTrack, globalPrivacyControl } = navigator as Navigator & { globalPrivacyControl?: boolean };
  return doNotTrack !== '1' && !globalPrivacyControl;
}

/**
 * Starts Google Analytics and Hooklink's own counter on the published site, unless the browser asks not to be tracked.
 *
 * Google Analytics counts page changes through "Page changes based on browser history events"
 * under Enhanced measurement, on by default. The router tells the counter through countPage.
 */
export function startAnalytics() {
  if (!allowed()) return;
  if (MEASUREMENT_ID) startGoogle();
  if (COUNTER_URL) startCounter();
}

function startGoogle() {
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
}

/** The counter loads no script: it is a few lines in this bundle, and the first view waits until the browser is idle. */
function startCounter() {
  counting = true;
  const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 1));
  idle(() => countPage());
  addEventListener('popstate', () => countPage());
  addEventListener('hashchange', () => countPage());
  // Links that leave the site, such as npm and GitHub. A beacon is still delivered after the page is gone.
  document.addEventListener('click', (event) => {
    const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!link || !/^https?:$/.test(link.protocol) || link.hostname === location.hostname) return;
    send({ t: 'outbound', to: (link.hostname + link.pathname).slice(0, 120) });
  }, { capture: true });
}

/** Counts a page view when the address changed. The router calls it after it moves to a page. */
export function countPage() {
  if (!counting) return;
  const page = location.pathname + location.hash;
  if (page === lastPage) return;
  const from = lastPage ? '' : referrerHost();
  lastPage = page;
  send(from ? { t: 'view', r: from } : { t: 'view' });
}

/** The site that sent the visitor, by its host alone, and only when it is another site. */
function referrerHost() {
  try {
    const host = new URL(document.referrer).hostname;
    return host !== location.hostname ? host : '';
  } catch {
    return '';
  }
}

/** text/plain keeps this a simple request, so the browser sends it without asking the server first. */
function send(record: Record<string, string>) {
  const body = JSON.stringify({ ...record, p: location.pathname + location.hash });
  try {
    if (navigator.sendBeacon?.(COUNTER_URL, new Blob([body], { type: 'text/plain' }))) return;
    void fetch(COUNTER_URL, { method: 'POST', body, keepalive: true, mode: 'no-cors', headers: { 'content-type': 'text/plain' } }).catch(() => {});
  } catch {
    // Counting must never break the page.
  }
}

/** Counts something a visitor did. Nothing is sent unless analytics started on this page. */
export function track(name: EventName, params: Record<string, string> = {}) {
  if (typeof window === 'undefined') return;
  if (counting) send({ ...params, t: name });
  if (!window.dataLayer) return;
  function gtag(..._: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments);
  }
  gtag('event', name, params);
}
