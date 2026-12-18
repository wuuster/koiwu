// The worker's side: one engine, and a handler for the page's messages. It does not know it is in a worker, so
// the same code is served over a message channel in tests.
import { Engine } from '../engine/engine';
import { AbortError, DataError, toErrorInfo } from '../engine/errors';
import type { FromWorker, ToWorker } from './protocol';
import type { ExportOptions, Query } from '../types';

export function createServer(post: (message: FromWorker, transfer?: Transferable[]) => void) {
  let engine: Engine | null = null;
  const controllers = new Map<number, AbortController>();
  const exports = new Map<number, ReadableStreamDefaultReader<Uint8Array>>();

  const fail = (id: number, error: unknown) => post({ t: 'error', id, error: toErrorInfo(error) });

  async function call(method: string, args: unknown[], signal: AbortSignal): Promise<unknown> {
    if (!engine) throw new DataError('invalid-query', 'nothing has been opened');
    const e = engine;
    switch (method) {
      case 'getRows':
        return e.getRows(args[0] as Query, args[1] as { offset: number; limit: number }, { signal });
      case 'stats':
        return e.stats(args[0] as string, args[1] as Query, { ...(args[2] as object), signal });
      case 'chart':
        return e.chart(args[0] as never, args[1] as Query, { signal });
      case 'aggregate':
        return e.aggregate(args[0] as never, args[1] as Query, { signal });
      case 'edit.apply':
        return e.edit.apply(args[0] as never, args[1] as never);
      case 'edit.undo':
        return e.edit.undo();
      case 'edit.redo':
        return e.edit.redo();
      case 'setColumnType':
        return e.setColumnType(args[0] as string, args[1] as never);
      default:
        throw new DataError('unsupported', `unknown request "${method}"`);
    }
  }

  function startExport(id: number, query: Query, options: Omit<ExportOptions, 'signal'>) {
    if (!engine) throw new DataError('invalid-query', 'nothing has been opened');
    exports.set(id, engine.export(query, options).getReader());
  }

  return {
    handle(message: ToWorker) {
      switch (message.t) {
        case 'open': {
          engine?.dispose();
          const next = new Engine(message.options);
          engine = next;
          next.subscribe(() => post({ t: 'snapshot', snapshot: next.getSnapshot() }));
          next.open(message.files.map(({ blob, name }) => new File([blob], name))).catch(() => {}); // the failure is in the snapshot the page is shown
          break;
        }
        case 'call': {
          const controller = new AbortController();
          controllers.set(message.id, controller);
          call(message.method, message.args, controller.signal).then(
            (value) => post({ t: 'result', id: message.id, value }),
            (error: unknown) => fail(message.id, error),
          ).finally(() => controllers.delete(message.id));
          break;
        }
        case 'cancel':
          controllers.get(message.id)?.abort();
          break;
        case 'export.start':
          try {
            startExport(message.id, message.query, message.options);
            post({ t: 'result', id: message.id, value: null });
          } catch (error) {
            fail(message.id, error);
          }
          break;
        case 'export.pull': {
          const reader = exports.get(message.id);
          if (!reader) return fail(message.id, new AbortError());
          reader.read().then(
            ({ value, done }) => {
              if (done) {
                exports.delete(message.id);
                post({ t: 'chunk', id: message.id, bytes: null });
              } else post({ t: 'chunk', id: message.id, bytes: value }, [value.buffer]);
            },
            (error: unknown) => {
              exports.delete(message.id);
              fail(message.id, error);
            },
          );
          break;
        }
        case 'export.cancel':
          void exports.get(message.id)?.cancel().catch(() => {});
          exports.delete(message.id);
          break;
        case 'dispose':
          for (const controller of controllers.values()) controller.abort();
          for (const reader of exports.values()) void reader.cancel().catch(() => {});
          exports.clear();
          engine?.dispose();
          engine = null;
          break;
      }
    },
  };
}
