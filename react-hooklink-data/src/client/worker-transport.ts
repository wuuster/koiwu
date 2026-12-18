import type { FromWorker, ToWorker, Transport } from './protocol';

/** A Web Worker running the engine. The worker file sits next to this one in the package. */
export function createWorkerTransport(): Transport {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  return {
    post: (message: ToWorker, transfer: Transferable[] = []) => worker.postMessage(message, transfer),
    onMessage: (handler) => worker.addEventListener('message', (event: MessageEvent<FromWorker>) => handler(event.data)),
    onFailure: (handler) => {
      worker.addEventListener('error', (event) => handler(new Error(event.message || 'the worker failed')));
      worker.addEventListener('messageerror', () => handler(new Error('the worker sent a message that could not be read')));
    },
    terminate: () => worker.terminate(),
  };
}
