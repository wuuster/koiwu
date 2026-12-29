const KEY = 'hooklink:last-visit';
let sending: Promise<void> = Promise.resolve();

/**
 * Counts a page view. The browser remembers the day it was last here and sends only that day, so visitors can be counted
 * without an id. One that asks not to be tracked sends the page alone, and nothing is saved in it.
 */
export function countView(url: string, page: string): Promise<void> {
  // One at a time, so that a first visit isn't sent twice.
  sending = sending.then(() => send(url, page)).catch(() => {});
  return sending;
}

async function send(url: string, page: string) {
  const { doNotTrack, globalPrivacyControl } = navigator as Navigator & { globalPrivacyControl?: boolean };
  let last: string | null | undefined;
  if (doNotTrack !== '1' && !globalPrivacyControl) {
    try {
      last = localStorage.getItem(KEY);
      if (last && !/^\d{4}-\d\d-\d\d$/.test(last)) last = null;
      // Saved before it is sent, because the visitor may leave before the reply comes.
      localStorage.setItem(KEY, last ?? new Date().toISOString().slice(0, 10));
    } catch {
      last = undefined;
    }
  }
  const undo = () => { if (last === null) localStorage.removeItem(KEY); };
  try {
    // A plain text body needs no permission request first.
    const reply = await fetch(url, { method: 'POST', body: JSON.stringify({ page, last }), keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (last === undefined) return;
    if (reply.status === 200) localStorage.setItem(KEY, await reply.text());
    else undo();
  } catch {
    undo();
  }
}
