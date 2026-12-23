// A model stream on a schedule, for fake timers: chunks arrive at set times, a chunk may end inside a
// character, the stream may stall, be aborted, or fail after some text.
export interface ScriptStep {
  after: number;
  bytes?: Uint8Array;
  fail?: string;
}

export function scriptedStream(steps: ScriptStep[], signal?: AbortSignal): ReadableStream<Uint8Array> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      let at = 0;
      let open = true;
      const next = () => {
        const step = steps[at++];
        if (!step) {
          open = false;
          return controller.close();
        }
        timer = setTimeout(() => {
          if (step.fail !== undefined) {
            open = false;
            return controller.error(new Error(step.fail));
          }
          if (step.bytes) controller.enqueue(step.bytes);
          next();
        }, step.after);
      };
      signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        if (open) controller.error(signal.reason);
      });
      next();
    },
    cancel() {
      clearTimeout(timer);
    },
  });
}

export const bytes = (text: string) => new TextEncoder().encode(text);
