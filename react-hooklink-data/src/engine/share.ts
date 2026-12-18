// Work that several callers want at once (building a column, sorting a view) is done once. A caller that gives
// up (its signal aborts) stops waiting at once; the work itself stops only when nobody is waiting any more.
import { AbortError } from './errors';

interface Flight<T> {
  promise: Promise<T>;
  waiters: number;
  controller: AbortController;
}

export class Flights<K, T> {
  private readonly flights = new Map<K, Flight<T>>();

  get size() {
    return this.flights.size;
  }

  join(key: K, signal: AbortSignal | undefined, start: (signal: AbortSignal) => Promise<T>): Promise<T> {
    let flight = this.flights.get(key);
    if (flight?.controller.signal.aborted) {
      // work that was cancelled and is still winding down is not something to join
      this.flights.delete(key);
      flight = undefined;
    }
    if (!flight) {
      const controller = new AbortController();
      const created: Flight<T> = {
        controller,
        waiters: 0,
        promise: start(controller.signal).finally(() => {
          if (this.flights.get(key) === created) this.flights.delete(key);
        }),
      };
      created.promise.catch(() => {}); // a failure nobody is waiting for is not an unhandled rejection
      this.flights.set(key, created);
      flight = created;
    }
    const joined = flight;
    joined.waiters++;
    return new Promise<T>((resolve, reject) => {
      const leave = () => {
        if (--joined.waiters === 0) joined.controller.abort();
      };
      if (signal?.aborted) {
        leave();
        reject(new AbortError());
        return;
      }
      const onAbort = () => {
        leave();
        reject(new AbortError());
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      joined.promise.then(
        (value) => {
          signal?.removeEventListener('abort', onAbort);
          resolve(value);
        },
        (error: unknown) => {
          signal?.removeEventListener('abort', onAbort);
          reject(error);
        },
      );
    });
  }

  abortAll() {
    for (const flight of this.flights.values()) flight.controller.abort();
  }
}
