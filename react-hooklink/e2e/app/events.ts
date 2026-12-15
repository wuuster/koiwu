declare global {
  interface Window {
    /** What happened, in order, for the tests to read. */
    events: string[];
  }
}

window.events = [];

export const record = (event: string) => void window.events.push(event);
