// The entry of the Web Worker. It is loaded by `new Worker(new URL('./worker.js', import.meta.url))`.
import { createServer } from './client/server';
import type { FromWorker, ToWorker } from './client/protocol';

const scope = self as unknown as { postMessage(message: FromWorker, transfer: Transferable[]): void; onmessage: ((event: MessageEvent<ToWorker>) => void) | null };
const server = createServer((message, transfer) => scope.postMessage(message, transfer ?? []));
scope.onmessage = (event) => server.handle(event.data);
