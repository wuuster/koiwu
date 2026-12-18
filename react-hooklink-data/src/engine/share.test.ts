import { describe, expect, it } from 'vitest';
import { AbortError } from './errors';
import { Flights, WindDown } from './share';

/** A job that stops only when it is told it may, as work does that is in the middle of reading a file. */
function job() {
  const log = { started: 0, active: 0, mostActive: 0, aborted: 0 };
  const finish: Array<() => void> = [];
  const start = (signal: AbortSignal) => {
    log.started++;
    log.active++;
    log.mostActive = Math.max(log.mostActive, log.active);
    return new Promise<string>((resolve, reject) => {
      finish.push(() => {
        log.active--;
        if (signal.aborted) {
          log.aborted++;
          reject(new AbortError());
        } else resolve('done');
      });
    });
  };
  return { log, start, finish: (n: number) => finish[n]!() };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('flights', () => {
  it('refuses at once a caller whose signal is already aborted, and stops the job it would have started', async () => {
    const flights = new Flights<string, string>();
    const work = job();
    const controller = new AbortController();
    controller.abort();
    await expect(flights.join('k', controller.signal, work.start)).rejects.toBeInstanceOf(AbortError);
    await tick();
    if (work.log.started > 0) work.finish(0); // the job began and was told to stop; let it end
    await tick();
    expect(work.log.active).toBe(0);
    expect(flights.size).toBe(0);
  });

  it('shares one job between callers, and stops it only when the last one leaves', async () => {
    const flights = new Flights<string, string>();
    const work = job();
    const [a, b] = [new AbortController(), new AbortController()];
    const first = flights.join('k', a.signal, work.start);
    const second = flights.join('k', b.signal, work.start);
    expect(work.log.started).toBe(1);
    a.abort();
    await expect(first).rejects.toBeInstanceOf(AbortError);
    expect(work.log.aborted).toBe(0); // someone is still waiting
    work.finish(0);
    await expect(second).resolves.toBe('done');
    expect(flights.size).toBe(0);
  });

  it('a new job for cancelled work waits until the cancelled work has finished', async () => {
    const flights = new Flights<string, string>();
    const work = job();
    const gone = new AbortController();
    const old = flights.join('k', gone.signal, work.start);
    gone.abort();
    await expect(old).rejects.toBeInstanceOf(AbortError);
    const fresh = flights.join('k', undefined, work.start);
    await tick();
    expect(work.log.started).toBe(1); // the new one has not begun: the old one still holds what it reserved
    work.finish(0);
    await tick();
    expect(work.log.started).toBe(2);
    work.finish(1);
    await expect(fresh).resolves.toBe('done');
    expect(work.log.mostActive).toBe(1);
  });

  it('a burst of cancel and ask again never has more than one job running, and the last is answered', async () => {
    const flights = new Flights<string, string>();
    const work = job();
    let controller: AbortController | null = null;
    let last!: Promise<string>;
    for (let i = 0; i < 25; i++) {
      controller?.abort();
      controller = new AbortController();
      last = flights.join('k', controller.signal, work.start);
      last.catch(() => {});
      await tick();
    }
    // Everything cancelled winds down one after the other; none was started while another was still running.
    for (let n = 0; n < 25 && work.log.started > n; n++) {
      work.finish(n);
      await tick();
    }
    await expect(last).resolves.toBe('done');
    expect(work.log.mostActive).toBe(1);
    expect(work.log.started).toBeLessThan(25); // the ones cancelled before they could begin never began
  });

  it('different keys wait for each other when the other was cancelled, but not when it is merely running', async () => {
    const windDown = new WindDown();
    const columns = new Flights<number, string>(windDown);
    const views = new Flights<string, string>(windDown);
    const work = job();
    const running = views.join('view', undefined, work.start); // not cancelled: others carry on beside it
    const alongside = columns.join(1, undefined, work.start);
    await tick();
    expect(work.log.started).toBe(2);
    const gone = new AbortController();
    const cancelled = columns.join(2, gone.signal, work.start);
    await tick();
    gone.abort();
    await expect(cancelled).rejects.toBeInstanceOf(AbortError);
    const next = views.join('another view', undefined, work.start);
    await tick();
    expect(work.log.started).toBe(3); // waits for the cancelled column, which has not finished
    work.finish(2);
    await tick();
    expect(work.log.started).toBe(4);
    work.finish(0);
    work.finish(1);
    work.finish(3);
    await expect(Promise.all([running, alongside, next])).resolves.toEqual(['done', 'done', 'done']);
  });

  it('work that was cancelled before it began never begins, and abortAll cancels everything', async () => {
    const flights = new Flights<string, string>();
    const work = job();
    const blocker = new AbortController();
    const first = flights.join('a', blocker.signal, work.start);
    blocker.abort();
    await expect(first).rejects.toBeInstanceOf(AbortError);
    const doomed = new AbortController();
    const second = flights.join('b', doomed.signal, work.start);
    doomed.abort();
    await expect(second).rejects.toBeInstanceOf(AbortError);
    work.finish(0);
    await tick();
    await tick();
    expect(work.log.started).toBe(1); // 'b' was cancelled while it waited, so it did not start

    const third = flights.join('c', undefined, work.start);
    third.catch(() => {});
    await tick();
    flights.abortAll();
    work.finish(1);
    await expect(third).rejects.toBeInstanceOf(AbortError);
  });
});
