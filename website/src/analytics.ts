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
}

/** Counts something a visitor did. Nothing is sent unless analytics started on this page. */
export function track(name: 'copy' | 'share' | 'helpful', params: Record<string, string> = {}) {
  if (typeof window === 'undefined' || !window.dataLayer) return;
  function gtag(..._: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments);
  }
  gtag('event', name, params);
}
