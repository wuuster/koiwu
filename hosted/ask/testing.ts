// Stand-ins for the tests: a few pages, and a model that replies from a script.
import type Anthropic from '@anthropic-ai/sdk';
import type { ModelClient } from './answer';
import type { SitePage } from './pages';

const page = (name: string, text: string): SitePage => ({
  package: 'Hooklink docs', version: '1.6.0', name, title: name, about: `About ${name}.`,
  path: `https://hooklink.github.io/${name}/`, url: `https://hooklink.github.io/${name}/`, text: `# ${name}\n\n${text}`,
});
export const PAGES = [
  page('useDebounce', 'Returns a value once it has stopped changing. Use it to debounce a search box.\n\n```tsx\nimport { useDebounce } from \'@koiwu/react-hooklink\';\nconst settled = useDebounce(value, 300);\n```'),
  page('useInterval', 'Runs a function on a timer.'),
  page('nextjs', 'Hooklink works with the Next.js App Router.'),
  page('useForm', 'Keeps the values of a form, and checks them.\n\n```ts\nfunction useForm<Values>(options: FormOptions<Values>): Form<Values>\n```\n\nPass `initialValues` and `onSubmit` from `@koiwu/react-hooklink`. `form.reset()` clears everything.'),
  page('FormField', 'Shows an input with its label.\n\n```tsx\n<FormField label="Email" name="email" />\n```\n\nImport it from `@koiwu/react-hooklink`. `label` is what stands above the input.'),
];

/** An answer that passes the checks once useDebounce has been read. */
export const GOOD = 'Use [useDebounce](https://hooklink.github.io/useDebounce/).';

/** One reply of the scripted model: words, lookups, both, or a failure. */
export interface Step {
  text?: string[];
  calls?: Array<[name: string, input: Record<string, unknown>]>;
  stop?: Anthropic.StopReason;
  fail?: Error;
  /** Whether the reply starts, and so costs something, before it fails. */
  begins?: boolean;
  /** Waits for this before replying, to test stopping. */
  wait?: Promise<void>;
}

export function scripted(steps: Step[]) {
  const requests: Anthropic.MessageStreamParams[] = [];
  const signals: Array<AbortSignal | undefined> = [];
  const client = {
    messages: {
      stream(params: Anthropic.MessageStreamParams, options?: { signal?: AbortSignal }) {
        // The caller goes on adding to its list, so a copy is kept.
        requests.push(structuredClone(params));
        signals.push(options?.signal);
        const step = steps[requests.length - 1];
        if (!step) throw new Error(`The script has no step ${requests.length}.`);
        const usage = { input_tokens: 1000, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 4000 };
        let heard = (_: unknown) => {};
        return {
          on(_: 'streamEvent', listener: (event: unknown) => void) {
            heard = listener;
            return this;
          },
          async finalMessage() {
            if (step.wait) {
              const aborted = new Promise<never>((_, reject) => {
                const stop = () => reject(new DOMException('Aborted', 'AbortError'));
                if (options?.signal?.aborted) stop();
                options?.signal?.addEventListener('abort', stop);
              });
              await Promise.race([step.wait, aborted]);
            }
            if (step.begins ?? !step.fail) heard({ type: 'message_start', message: { usage: { ...usage, output_tokens: 1 } } });
            if (step.fail) throw step.fail;
            const calls = step.calls ?? [];
            return {
              content: [
                ...(step.text ? [{ type: 'text', text: step.text.join('') }] : []),
                ...calls.map(([name, input], i) => ({ type: 'tool_use', id: `call-${requests.length}-${i}`, name, input })),
              ],
              stop_reason: step.stop ?? (calls.length ? 'tool_use' : 'end_turn'),
              usage,
            };
          },
        };
      },
    },
  } as unknown as ModelClient;
  return { client, requests, signals };
}
