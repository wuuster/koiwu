// Work that several callers want at once (building a column, sorting a view) is done once. A caller that gives
// up (its signal aborts) stops waiting at once; the work itself stops only when nobody is waiting any more.
import { AbortError } from './errors';

const nothing = () => {};

/**
 * Work that was cancelled and has not finished yet. It stops at its next look at the signal, which can be a whole file
 * window away, and until then it still holds what it reserved. A new job waits for it: otherwise a visitor typing in a
 * filter box starts a new column build with every key press, the cancelled ones pile up, and together they hold more
 * memory than the budget allows, so the build for the last key press is refused for want of memory that is about to be freed.
 */
export class WindDown {
  private readonly pending = new Set<Promise<void>>();

  add(work: Promise<unknown>) {
    const done: Promise<void> = work.then(nothing, nothing).then(() => void this.pending.delete(done));
    this.pending.add(done);
  }

  /** Resolves when everything cancelled so far has finished; null when there is nothing to wait for. */
  settled(): Promise<unknown> | null {
    return this.pending.size ? Promise.all([...this.pending]) : null;
  }
}

interface Flight<T> {
  promise: Promise<T>;
  waiters: number;
  controller: AbortController;
}

export class Flights<K, T> {
  private readonly flights = new Map<K, Flight<T>>();

  constructor(private readonly windDown = new WindDown()) {}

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
      const waiting = this.windDown.settled();
      // Cancelled work still winding down finishes first; and a job that was cancelled before it began never begins.
      const begin = () => (controller.signal.aborted ? Promise.reject(new AbortError()) : start(controller.signal));
      const created: Flight<T> = {
        controller,
        waiters: 0,
        promise: (waiting ? waiting.then(begin) : begin()).finally(() => {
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
        if (--joined.waiters === 0) this.stop(joined);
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

  private stop(flight: Flight<T>) {
    if (flight.controller.signal.aborted) return;
    flight.controller.abort();
    this.windDown.add(flight.promise);
  }

  abortAll() {
    for (const flight of this.flights.values()) this.stop(flight);
  }
}
