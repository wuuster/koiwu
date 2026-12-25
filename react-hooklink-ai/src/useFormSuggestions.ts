import { useCallback, useEffect, useRef, useState } from 'react';
import { useAnnouncer } from '@koiwu/react-hooklink';

export interface SuggestionField {
  /** What the person calls the field. It names the field to the model and in the buttons. */
  label: string;
  /** The only values allowed, for a select or a set of radios. */
  options?: readonly string[];
}

export interface SuggestionTool {
  name: 'suggest_fields';
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface SuggestionRequest {
  /** Offer this tool to your model, and return the input it calls it with. */
  tool: SuggestionTool;
  /** What you passed to `suggest`, such as the text to fill the form from. */
  context: string;
  signal: AbortSignal;
}

export interface FormSuggestionsOptions<Name extends string> {
  model: (request: SuggestionRequest) => Promise<unknown>;
  /** Called only when the person accepts a suggestion. Write it into your form here. */
  onAccept: (name: Name, value: string) => void;
  /** What the field holds now. `acceptAll` leaves a field that holds something else than the suggestion. */
  getValue: (name: Name) => unknown;
  /** Announced when suggestions arrive. */
  readyMessage?: (count: number) => string;
  /** Announced when the request fails. An empty string says nothing. */
  errorMessage?: string;
  /**
   * `accept` names the button that accepts one suggestion. Keep the words the button shows at the start,
   * so that someone using voice control can say what they see.
   */
  labels?: { accept?: (field: string, value: string) => string };
}

export interface UseFormSuggestions<Name extends string> {
  suggest: (context: string) => Promise<void>;
  status: 'idle' | 'asking' | 'done' | 'error';
  error: Error | null;
  /** What is suggested and not yet accepted or dismissed. */
  suggestions: Partial<Record<Name, string>>;
  /** Writes one suggestion, over whatever the field holds: the person asked for this one. */
  accept: (name: Name) => void;
  /** Writes the suggestions for empty fields. The rest stay, to be accepted one by one. */
  acceptAll: () => void;
  dismiss: (name: Name) => void;
  reset: () => void;
  /** Props for the button that accepts one suggestion: its name says which field and which value. */
  acceptProps: (name: Name) => { type: 'button'; 'aria-label': string; onClick: () => void };
}

const toolFor = (fields: Record<string, SuggestionField>): SuggestionTool => ({
  name: 'suggest_fields',
  description: 'Suggest values for a form the person is filling in. Include only fields you have a real value for; never guess.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    properties: Object.fromEntries(
      Object.entries(fields).map(([name, field]) => [name, { type: 'string', description: field.label, ...(field.options ? { enum: [...field.options] } : {}) }]),
    ),
  },
});

// A model's output is untrusted: only the fields asked about, only text, only allowed options.
const check = (input: unknown, fields: Record<string, SuggestionField>): Record<string, string> => {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new Error('The model did not suggest any values.');
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(input)) {
    if (!Object.hasOwn(fields, name) || typeof value !== 'string' || !value.trim()) continue;
    const { options } = fields[name]!;
    if (!options || options.includes(value)) out[name] = value;
  }
  return out;
};

interface State {
  status: UseFormSuggestions<string>['status'];
  error: Error | null;
  values: Record<string, string>;
}
const IDLE: State = { status: 'idle', error: null, values: {} };

/**
 * Suggestions for a form's fields from your model. Nothing is written into the form until the person
 * accepts it, field by field or all at once. Accepting all of them never writes over a field that is filled.
 *
 * With `useForm`: `onAccept: (name, value) => form.setValue(name, value)` and
 * `getValue: (name) => form.getValue(name)`.
 *
 * @see node_modules/@koiwu/react-hooklink-ai/docs/use-form-suggestions.md
 */
export function useFormSuggestions<Name extends string>(
  fields: Record<Name, SuggestionField>,
  { model, onAccept, getValue, readyMessage = (count) => (count === 1 ? '1 suggestion ready' : `${count || 'No'} suggestions ready`), errorMessage = 'The suggestions failed', labels }: FormSuggestionsOptions<Name>,
): UseFormSuggestions<Name> {
  const [state, setState] = useState<State>(IDLE);
  const announce = useAnnouncer();
  const running = useRef<AbortController | null>(null);
  const latest = useRef({ fields, model, onAccept, getValue, readyMessage, errorMessage });
  useEffect(() => {
    latest.current = { fields, model, onAccept, getValue, readyMessage, errorMessage };
  });
  useEffect(() => () => running.current?.abort(), []);
  // What is on offer now, so that two calls in one event do not accept a value twice.
  const offered = useRef<Record<string, string>>({});

  const offer = useCallback((next: State) => {
    offered.current = next.values;
    setState(next);
  }, []);

  const reset = useCallback(() => {
    running.current?.abort();
    offer(IDLE);
  }, [offer]);

  const suggest = useCallback(
    async (context: string) => {
      running.current?.abort();
      const controller = new AbortController();
      running.current = controller;
      const { signal } = controller;
      offer({ ...IDLE, status: 'asking' });
      try {
        const input = await latest.current.model({ tool: toolFor(latest.current.fields), context, signal });
        if (signal.aborted) return;
        const values = check(input, latest.current.fields);
        offer({ status: 'done', error: null, values });
        announce(latest.current.readyMessage(Object.keys(values).length));
      } catch (error) {
        if (signal.aborted) return;
        offer({ status: 'error', values: {}, error: error instanceof Error ? error : new Error(String(error)) });
        if (latest.current.errorMessage) announce(latest.current.errorMessage, 'assertive');
      }
    },
    [announce, offer],
  );

  const take = useCallback(
    (name: string) => {
      if (!Object.hasOwn(offered.current, name)) return undefined;
      const value = offered.current[name]!;
      const { [name]: _taken, ...rest } = offered.current;
      offered.current = rest;
      setState((now) => ({ ...now, values: rest }));
      // The fields may have changed since this was offered: a removed field or option is not written.
      return Object.hasOwn(check({ [name]: value }, latest.current.fields), name) ? value : undefined;
    },
    [],
  );

  const accept = useCallback(
    (name: Name) => {
      const value = take(name);
      if (value !== undefined) latest.current.onAccept(name, value);
    },
    [take],
  );
  const acceptAll = useCallback(() => {
    for (const [name, value] of Object.entries(offered.current)) {
      const held = latest.current.getValue(name as Name);
      const empty = held === undefined || held === null || String(held).trim() === '';
      if (empty || held === value) accept(name as Name);
    }
  }, [accept]);
  const dismiss = useCallback((name: Name) => void take(name), [take]);

  const suggestions = state.values as Partial<Record<Name, string>>;
  const label = labels?.accept ?? ((field: string, value: string) => `Use ${value} for ${field}`);
  const acceptProps = (name: Name) => ({
    type: 'button' as const,
    // A field that has since been removed is named by its key rather than throwing while rendering.
    'aria-label': label(fields[name]?.label ?? name, suggestions[name] ?? ''),
    onClick: () => accept(name),
  });

  return { suggest, status: state.status, error: state.error, suggestions, accept, acceptAll, dismiss, reset, acceptProps };
}
