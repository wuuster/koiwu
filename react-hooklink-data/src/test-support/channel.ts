// A transport over a MessageChannel: the same structured cloning a Worker does, without a Worker.
import { createServer } from '../client/server';
import type { FromWorker, ToWorker, Transport } from '../client/protocol';

export interface ChannelControls {
  /** Make the other side fail, as an uncaught error in a worker does. */
  crash(error?: Error): void;
  /** Stop answering cancel messages, as a worker stuck in a long loop would. */
  ignoreCancel: boolean;
  /** Every message the page sent, in order. */
  sent: ToWorker[];
  terminated: boolean;
}

export function createChannelTransport(): { transport: Transport; controls: ChannelControls } {
  const { port1, port2 } = new MessageChannel();
  const controls: ChannelControls = { crash: () => {}, ignoreCancel: false, sent: [], terminated: false };
  const server = createServer((message, transfer) => port2.postMessage(message, transfer ?? []));
  port2.onmessage = (event: MessageEvent<ToWorker>) => {
    if (controls.terminated) return;
    if (event.data.t === 'cancel' && controls.ignoreCancel) return;
    server.handle(event.data);
  };
  let failure: ((error: Error) => void) | undefined;
  const transport: Transport = {
    post: (message, transfer = []) => {
      controls.sent.push(message);
      if (!controls.terminated) port1.postMessage(message, transfer);
    },
    onMessage: (handler) => {
      port1.onmessage = (event: MessageEvent<FromWorker>) => {
        if (!controls.terminated) handler(event.data);
      };
    },
    onFailure: (handler) => (failure = handler),
    terminate: () => {
      controls.terminated = true;
      port1.close();
      port2.close();
    },
  };
  controls.crash = (error = new Error('the worker crashed')) => failure?.(error);
  return { transport, controls };
}
