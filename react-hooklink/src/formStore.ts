// The state behind one form, kept outside React so a hook can re-render only for the
// fields it reads. Internal. Public types are re-exported from useForm.
import { createEmitter } from './createEmitter';
import { FormPathError, getIn, isEqual, isIndex, parsePath, requirePath, setIn } from './formPath';

// ---- Standard Schema (https://standardschema.dev), the shared shape of Zod, Valibot, ArkType and others ----

export interface StandardSchema<Input = unknown, Output = Input> {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (
      value: unknown,
    ) => StandardResult<Output> | Promise<StandardResult<Output>>;
    readonly types?: { readonly input: Input; readonly output: Output } | undefined;
  };
}
export type StandardResult<Output> =
  | { readonly value: Output; readonly issues?: undefined }
  | { readonly issues: readonly StandardIssue[] };
export interface StandardIssue {
  readonly message: string;
  readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[] | undefined;
}
export type InferInput<S> = S extends StandardSchema<infer Input, never> ? Input : never;
export type InferOutput<S> = S extends StandardSchema<never, infer Output> ? Output : never;

// ---- Options the store reads at the moment it needs them ----

export interface FieldRules<Values = unknown> {
  /** Checked first, and at once. Return a message when the value is not acceptable. */
  validate?: (value: unknown, values: Values) => string | undefined | void;
  /** Checked only when the other checks pass. Its `signal` is aborted when a newer check starts. */
  validateAsync?: (value: unknown, values: Values, signal: AbortSignal) => Promise<string | undefined | void>;
}
export type ValidateOn = 'change' | 'blur' | 'submit';
export interface SubmitResult {
  /** Messages from the server, by field path. They show only where the field has not changed since the submit. */
  errors?: Readonly<Record<string, string>>;
  /** A message about the form as a whole. */
  formError?: string;
}
export interface FormMessages {
  /** Shown when a check throws or rejects: a check that could not run never counts as passing. */
  validationFailed?: string;
  /** Shown when some server errors no longer apply because their fields changed. */
  staleErrors?: (count: number) => string;
}
export interface StoreConfig {
  schema?: StandardSchema<never, unknown> | undefined;
  fields?: Readonly<Record<string, FieldRules<never>>> | undefined;
  validateOn: ValidateOn;
  messages: FormMessages | undefined;
  onSubmit?: ((values: never, context: { signal: AbortSignal }) => unknown) | undefined;
}
export interface FormMeta {
  submitting: boolean;
  submitCount: number;
  submitted: boolean;
  formError: string | undefined;
  droppedErrors: number;
  /** What the last `onSubmit` threw, if it threw. Never shown by the inspector. */
  submitError: unknown;
}

const encodeSegment = (segment: string) => segment.replace(/[%.[\]]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
const decodeSegment = (segment: string) => segment.replace(/%([0-9a-f]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
const message = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined);
const isRecord = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

export function createFormStore<Values extends object>(initialValues: Values) {
  let values: Values = initialValues;
  let initial: Values = initialValues;
  let errors = new Map<string, string>();
  // When each field's message was last set, in order: a check that began before it must not replace it.
  let stamp = 0;
  const stamps = new Map<string, number>();
  let touched = new Set<string>();
  let keyMap = new Map<string, string[]>();
  let keyCounter = 0;
  const versions = new Map<string, number>();
  const runs = new Map<string, number>();
  const controllers = new Map<string, AbortController>();
  const elements = new Map<string, HTMLElement>();
  const refs = new Map<string, (element: HTMLElement | null) => void>();
  const emitter = createEmitter();

  // Goes up when a list changes shape or the whole form is replaced: everything re-reads.
  let structure = 0;
  let valuesVersion = 0;
  let errorsVersion = 0;
  let metaVersion = 0;
  let epoch = 0;
  let meta: FormMeta = { submitting: false, submitCount: 0, submitted: false, formError: undefined, droppedErrors: 0, submitError: undefined };
  let config: StoreConfig = { validateOn: 'blur', messages: undefined };
  let submitting: Promise<boolean> | undefined;
  /** The values the last submit that passed its checks sent: a caller that joined it only has these to go by, not what it saw when it asked. */
  let lastSent: unknown;
  let submitController: AbortController | undefined;

  // ---- identities: a field is known by the keys of the list items on its way, not by their positions ----

  const newKey = () => `k${++keyCounter}`;

  function keysFor(arrayId: string, length: number, keys = keyMap, allocate = true): string[] {
    let list = keys.get(arrayId);
    if (!list) {
      list = [];
      if (allocate) keys.set(arrayId, list);
    }
    if (allocate) {
      while (list.length < length) list.push(newKey());
      if (list.length > length) list.length = length;
    }
    return list;
  }

  /** `payments[k3].amount` for the path `payments.0.amount`. A position with no key yet gets a temporary one. */
  function idFor(segments: readonly string[], root: unknown = values, keys = keyMap, allocate = true): string {
    let id = '';
    let node = root;
    for (const segment of segments) {
      if (Array.isArray(node)) {
        const index = isIndex(segment) ? Number(segment) : -1;
        const key = keysFor(id, node.length, keys, allocate)[index];
        id += `[${key ?? `#${segment}`}]`;
        node = (node as unknown[])[index];
      } else {
        id += `${id === '' ? '' : '.'}${encodeSegment(segment)}`;
        node = isRecord(node) && Object.hasOwn(node, segment) ? node[segment] : undefined;
      }
    }
    return id;
  }

  /** The current path for an id, or `undefined` when the item it belongs to is gone. */
  function pathOf(id: string): string | undefined {
    const out: string[] = [];
    let i = 0;
    while (i < id.length) {
      if (id[i] === '[') {
        const end = id.indexOf(']', i);
        const index = keyMap.get(id.slice(0, i))?.indexOf(id.slice(i + 1, end)) ?? -1;
        if (index < 0) return undefined;
        out.push(String(index));
        i = end + 1;
      } else {
        if (id[i] === '.') i++;
        let end = i;
        while (end < id.length && id[end] !== '.' && id[end] !== '[') end++;
        out.push(decodeSegment(id.slice(i, end)));
        i = end;
      }
    }
    return out.join('.');
  }

  function ancestorsOf(id: string): string[] {
    const result: string[] = [];
    for (let i = 0; i < id.length; i++) if (id[i] === '.' || id[i] === '[') result.push(id.slice(0, i));
    return result;
  }

  const underPrefix = (id: string, prefix: string, includeSelf: boolean) =>
    (includeSelf && id === prefix) || id.startsWith(`${prefix}.`) || id.startsWith(`${prefix}[`);

  /** Forgets what is stored for an item that was removed or replaced. */
  function dropUnder(prefix: string, includeSelf: boolean) {
    for (const id of [...errors.keys()]) if (underPrefix(id, prefix, includeSelf)) errors.delete(id);
    for (const id of [...stamps.keys()]) if (underPrefix(id, prefix, includeSelf)) stamps.delete(id);
    for (const id of [...touched]) if (underPrefix(id, prefix, includeSelf)) touched.delete(id);
    for (const id of [...keyMap.keys()]) if (underPrefix(id, prefix, includeSelf)) keyMap.delete(id);
    for (const key of [...versions.keys()]) if (underPrefix(key.slice(2), prefix, includeSelf)) versions.delete(key);
    errorsVersion++;
  }

  // ---- versions: what a hook reads to know whether anything it shows has changed ----

  function bump(kind: 'v' | 'e' | 't', id: string) {
    for (const key of [id, ...ancestorsOf(id)]) versions.set(`${kind}:${key}`, (versions.get(`${kind}:${key}`) ?? 0) + 1);
  }
  const versionOf = (kind: 'v' | 'e' | 't', id: string) => (versions.get(`${kind}:${id}`) ?? 0) + structure;

  function emit() {
    emitter.emit();
  }

  function setMeta(patch: Partial<FormMeta>) {
    meta = { ...meta, ...patch };
    metaVersion++;
    emit();
  }

  // ---- reading ----

  let errorsCache: { at: string; value: Readonly<Record<string, string>> } = { at: '', value: {} };
  function getErrors(): Readonly<Record<string, string>> {
    const at = `${errorsVersion}:${structure}`;
    if (errorsCache.at !== at) {
      const record: Record<string, string> = Object.create(null) as Record<string, string>;
      for (const [id, text] of errors) {
        const path = pathOf(id);
        if (path === undefined) errors.delete(id);
        else record[path] = text;
      }
      errorsCache = { at, value: record };
    }
    return errorsCache.value;
  }

  function getValue(path: string): unknown {
    return getIn(values, requirePath(path));
  }

  // ---- writing ----

  function setError(id: string, text: string | undefined) {
    stamps.set(id, ++stamp);
    if (errors.get(id) === text || (text === undefined && !errors.has(id))) return;
    if (text === undefined) errors.delete(id);
    else errors.set(id, text);
    errorsVersion++;
    bump('e', id);
    emit();
  }

  function setValue(path: string, value: unknown, validateAfter = true) {
    const segments = requirePath(path);
    const id = idFor(segments);
    const previous = getIn(values, segments);
    if (Object.is(previous, value)) return;
    values = setIn(values, segments, value);
    valuesVersion++;
    if (Array.isArray(previous) || Array.isArray(value) || isRecord(previous) || isRecord(value)) {
      // The shape underneath may have changed, so the keys of the items there no longer mean anything.
      if (Array.isArray(previous) || Array.isArray(value)) dropUnder(id, false);
      structure++;
    }
    bump('v', id);
    emit();
    if (validateAfter) afterChange(path, id);
  }

  function afterChange(path: string, id: string) {
    const { validateOn } = config;
    if (validateOn === 'change' || (validateOn === 'blur' && errors.has(id))) void validateField(path);
    else if (validateOn === 'submit' && errors.has(id)) setError(id, undefined);
  }

  function touch(path: string) {
    const id = idFor(requirePath(path));
    if (touched.has(id)) return;
    touched.add(id);
    bump('t', id);
    emit();
  }

  function blur(path: string) {
    touch(path);
    if (config.validateOn !== 'submit') void validateField(path);
  }

  function reset(next?: Values) {
    if (next) initial = next;
    values = initial;
    errors = new Map();
    stamps.clear();
    touched = new Set();
    keyMap = new Map();
    versions.clear();
    runs.clear();
    controllers.forEach((c) => c.abort());
    controllers.clear();
    epoch++;
    structure++;
    valuesVersion++;
    errorsVersion++;
    submitController?.abort();
    submitting = undefined; // a new submit may start while the old one finishes unheard
    meta = { submitting: false, submitCount: 0, submitted: false, formError: undefined, droppedErrors: 0, submitError: undefined };
    metaVersion++;
    emit();
  }

  function resetField(path: string) {
    const segments = requirePath(path);
    const id = idFor(segments);
    const next = getIn(initial, segments);
    values = setIn(values, segments, next);
    dropUnder(id, false);
    errors.delete(id);
    touched.delete(id);
    structure++;
    valuesVersion++;
    emit();
  }

  /** Takes new initial values in, keeping what the person has already edited. */
  function reinitialize(next: Values) {
    const merge = (current: unknown, old: unknown, fresh: unknown): unknown => {
      if (isEqual(current, old)) return fresh;
      if (isRecord(current) && isRecord(old) && isRecord(fresh)) {
        const out: Record<string, unknown> = {};
        for (const key of new Set([...Object.keys(fresh), ...Object.keys(current)])) {
          out[key] = Object.hasOwn(current, key) ? merge(current[key], old[key], fresh[key]) : fresh[key];
        }
        return out;
      }
      return current;
    };
    values = merge(values, initial, next) as Values;
    initial = next;
    structure++;
    valuesVersion++;
    emit();
  }

  // ---- lists ----

  function editList(path: string, edit: (items: unknown[], keys: string[], arrayId: string) => void) {
    const segments = requirePath(path);
    const current = getIn(values, segments);
    if (current !== undefined && !Array.isArray(current)) throw new FormPathError(`"${path}" is not a list.`);
    const items = ((current as unknown[] | undefined) ?? []).slice();
    const arrayId = idFor(segments);
    const keys = keysFor(arrayId, items.length);
    edit(items, keys, arrayId);
    values = setIn(values, segments, items);
    structure++;
    valuesVersion++;
    errorsVersion++;
    emit();
  }

  const lists = {
    append: (path: string, value: unknown) => editList(path, (items, keys) => (items.push(value), keys.push(newKey()))),
    prepend: (path: string, value: unknown) => editList(path, (items, keys) => (items.unshift(value), keys.unshift(newKey()))),
    insert: (path: string, index: number, value: unknown) =>
      editList(path, (items, keys) => {
        const at = Math.max(0, Math.min(index, items.length));
        items.splice(at, 0, value);
        keys.splice(at, 0, newKey());
      }),
    remove: (path: string, index: number) =>
      editList(path, (items, keys, arrayId) => {
        if (!(index >= 0 && index < items.length)) return;
        items.splice(index, 1);
        const [gone] = keys.splice(index, 1);
        dropUnder(`${arrayId}[${gone}]`, true);
      }),
    move: (path: string, from: number, to: number) =>
      editList(path, (items, keys) => {
        if (!(from >= 0 && from < items.length && to >= 0 && to < items.length)) return;
        items.splice(to, 0, ...items.splice(from, 1));
        keys.splice(to, 0, ...keys.splice(from, 1));
      }),
    swap: (path: string, a: number, b: number) =>
      editList(path, (items, keys) => {
        if (!(a >= 0 && a < items.length && b >= 0 && b < items.length)) return;
        [items[a], items[b]] = [items[b], items[a]];
        [keys[a], keys[b]] = [keys[b] as string, keys[a] as string];
      }),
    replace: (path: string, next: readonly unknown[]) =>
      editList(path, (items, keys, arrayId) => {
        dropUnder(arrayId, false);
        items.length = 0;
        items.push(...next);
        keys.length = 0; // new items, new identities
      }),
  };

  // ---- validation ----

  const ruleFor = (segments: readonly string[]): FieldRules<never> | undefined => {
    const rules = config.fields;
    if (!rules) return undefined;
    return rules[segments.join('.')] ?? rules[segments.map((s) => (isIndex(s) ? '*' : s)).join('.')];
  };

  const failure = () => config.messages?.validationFailed ?? 'This could not be checked. Please try again.';

  const issueSegments = (issue: StandardIssue): string[] =>
    (issue.path ?? []).map((part) => String(typeof part === 'object' ? part.key : part));

  const sameSegments = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((s, i) => s === b[i]);

  /** Every position of `pattern` in `root`, with `*` standing for each item of a list. */
  function expand(pattern: string, root: unknown): string[][] {
    let found: { segments: string[]; node: unknown }[] = [{ segments: [], node: root }];
    for (const part of pattern.split('.')) {
      found = found.flatMap(({ segments, node }) => {
        if (part !== '*') return [{ segments: [...segments, part], node: isRecord(node) && Object.hasOwn(node, part) ? node[part] : Array.isArray(node) && isIndex(part) ? node[Number(part)] : undefined }];
        return Array.isArray(node) ? node.map((item: unknown, index) => ({ segments: [...segments, String(index)], node: item })) : [];
      });
    }
    return found.map(({ segments }) => segments);
  }

  async function validateField(path: string): Promise<void> {
    const segments = requirePath(path);
    const id = idFor(segments);
    const run = (runs.get(id) ?? 0) + 1;
    runs.set(id, run);
    controllers.get(id)?.abort();
    const controller = new AbortController();
    controllers.set(id, controller);
    const startEpoch = epoch;
    const since = stamp;
    const snapshot = values;
    const value = getIn(snapshot, segments);
    let text: string | undefined;
    try {
      const rule = ruleFor(segments);
      text = message(rule?.validate?.(value as never, snapshot as never));
      if (text === undefined && config.schema) {
        const result = await config.schema['~standard'].validate(snapshot);
        text = result.issues?.find((issue) => sameSegments(issueSegments(issue), segments))?.message;
      }
      if (text === undefined && rule?.validateAsync) {
        text = message(await rule.validateAsync(value as never, snapshot as never, controller.signal));
      }
    } catch {
      text = failure();
    }
    // Only the newest check for a field writes, and not after the form was reset or the item was removed.
    const now = pathOf(id);
    if (runs.get(id) !== run || epoch !== startEpoch || now === undefined) return;
    controllers.delete(id);
    // An answer is about the value that was checked: if the field has another value now, nothing was found out about it.
    if (!Object.is(value, getIn(values, parsePath(now) ?? segments))) return;
    // ...and a message that was set by hand (a server's, say) after the check began is newer than its answer.
    if ((stamps.get(id) ?? 0) > since) return;
    setError(id, text);
  }

  /** Checks the given fields, or the whole form. Sets the errors, and says whether all passed. */
  async function validate(paths?: readonly string[]): Promise<{ ok: boolean; output: unknown; snapshot: unknown; keysSnapshot: Map<string, string[]> }> {
    const startEpoch = ++epoch;
    const since = stamp;
    controllers.forEach((c) => c.abort());
    controllers.clear();
    // Lists get their keys now, so what is found below is matched to items, not to positions.
    const snapshot = values;
    const snapshotAt = new Map<string, unknown>();
    const walk = (node: unknown, id: string) => {
      snapshotAt.set(id, node);
      if (Array.isArray(node)) {
        const keys = keysFor(id, node.length);
        node.forEach((item, index) => walk(item, `${id}[${keys[index]}]`));
      } else if (isRecord(node)) for (const key of Object.keys(node)) walk(node[key], `${id === '' ? '' : `${id}.`}${encodeSegment(key)}`);
    };
    walk(snapshot, '');
    const keysSnapshot = new Map([...keyMap].map(([id, list]) => [id, list.slice()] as const));
    const idOf = (segments: readonly string[]) => idFor(segments, snapshot, keysSnapshot, false);

    const wanted = paths?.map((path) => requirePath(path));
    const wantedIds = wanted && new Set(wanted.map((segments) => idOf(segments)));
    const found = new Map<string, string>();
    let formLevel: string | undefined;
    let output: unknown = snapshot;

    const targets: string[][] = wanted ?? Object.keys(config.fields ?? {}).flatMap((pattern) => expand(pattern, snapshot));
    try {
      for (const segments of targets) {
        const text = message(ruleFor(segments)?.validate?.(getIn(snapshot, segments) as never, snapshot as never));
        if (text) found.set(idOf(segments), text);
      }
      if (config.schema) {
        const result = await config.schema['~standard'].validate(snapshot);
        if (result.issues) {
          for (const issue of result.issues) {
            const segments = issueSegments(issue);
            // A key that holds a dot (or a name no path may use) cannot be reached by any field: it speaks for the form.
            if (segments.length === 0 || parsePath(segments.join('.'))?.length !== segments.length) {
              if (!wanted) formLevel ??= issue.message;
              continue;
            }
            const id = idOf(segments);
            if ((!wantedIds || wantedIds.has(id)) && !found.has(id)) found.set(id, issue.message);
          }
        } else output = result.value;
      }
      await Promise.all(
        targets.map(async (segments) => {
          const id = idOf(segments);
          const rule = ruleFor(segments);
          if (found.has(id) || !rule?.validateAsync) return;
          try {
            const text = message(await rule.validateAsync(getIn(snapshot, segments) as never, snapshot as never, new AbortController().signal));
            if (text) found.set(id, text);
          } catch {
            found.set(id, failure());
          }
        }),
      );
    } catch {
      formLevel = failure();
    }

    if (epoch !== startEpoch) return { ok: false, output, snapshot, keysSnapshot };
    // What was found is about the values that were checked. A field that has another value now is left as a newer check or the change made it.
    // A field with no key in the values was checked as nothing, and still is nothing (`snapshotAt.get` is `undefined` for it).
    const unchanged = (id: string) => {
      const now = pathOf(id);
      return now !== undefined && Object.is(snapshotAt.get(id), getIn(values, parsePath(now) ?? []));
    };
    // What was found replaces the message of a field that was checked as it is now; a message set by hand since the check began stays.
    const current = (id: string) => unchanged(id) && (stamps.get(id) ?? 0) <= since;
    if (wantedIds) {
      for (const id of wantedIds) if (current(id)) setError(id, found.get(id));
    } else {
      const next = new Map<string, string>();
      for (const [id, text] of found) if (current(id)) next.set(id, text);
      for (const [id, text] of errors) if (!current(id)) next.set(id, text);
      errors = next;
      errorsVersion++;
      structure++; // every field may have gained or lost its error
    }
    if (formLevel !== undefined) setMeta({ formError: formLevel });
    else emit();
    // A message that stands on a field that was checked (one said by hand since the check began, say) means the form is not valid.
    const standing = wantedIds ? [...wantedIds].some((id) => errors.has(id)) : errors.size > 0;
    return { ok: found.size === 0 && formLevel === undefined && !standing, output, snapshot, keysSnapshot };
  }

  // ---- focus ----

  function register(path: string): (element: HTMLElement | null) => void {
    let callback = refs.get(path);
    if (!callback) {
      let attached: { id: string; element: HTMLElement } | undefined;
      callback = (element) => {
        if (element) {
          const segments = parsePath(path);
          if (!segments) return;
          attached = { id: idFor(segments), element };
          elements.set(attached.id, element);
        } else if (attached) {
          if (elements.get(attached.id) === attached.element) elements.delete(attached.id);
          attached = undefined;
        }
      };
      refs.set(path, callback);
      if (refs.size > 5000) refs.delete(refs.keys().next().value as string);
    }
    return callback;
  }

  function focusFirstInvalid(): boolean {
    const candidates = [...errors.keys()].map((id) => elements.get(id)).filter((el): el is HTMLElement => !!el && el.isConnected);
    candidates.sort((a, b) => (a.compareDocumentPosition(b) & 4 /* FOLLOWING */ ? -1 : 1));
    candidates[0]?.focus();
    return candidates.length > 0;
  }

  function focusField(path: string): boolean {
    const element = elements.get(idFor(requirePath(path)));
    element?.focus();
    return !!element;
  }

  // ---- submit ----

  /** Puts server messages on the fields they belong to, unless those fields have changed since. */
  function attachServerErrors(received: Readonly<Record<string, string>>, snapshot: unknown, keysSnapshot: Map<string, string[]>): number {
    let dropped = 0;
    for (const [path, text] of Object.entries(received)) {
      const segments = parsePath(path);
      if (!segments || message(text) === undefined) {
        dropped++;
        continue;
      }
      const id = idFor(segments, snapshot, keysSnapshot, false);
      const now = pathOf(id);
      const unchanged = now !== undefined && Object.is(getIn(snapshot, segments), getIn(values, now.split('.')));
      if (!unchanged) dropped++;
      else {
        errors.set(id, text);
        bump('e', id);
      }
    }
    errorsVersion++;
    return dropped;
  }

  async function runSubmit(): Promise<boolean> {
    const controller = new AbortController();
    submitController = controller;
    setMeta({ submitting: true, submitCount: meta.submitCount + 1, submitted: true, formError: undefined, droppedErrors: 0, submitError: undefined });
    try {
      // The values that were checked are the values that are sent, and the ones a server message is matched against:
      // anything typed while the check was running is a change after the submit.
      const { ok, output, snapshot, keysSnapshot } = await validate();
      if (controller.signal.aborted) return false;
      if (!ok) {
        focusFirstInvalid();
        return false;
      }
      lastSent = snapshot;
      const result = (await config.onSubmit?.(output as never, { signal: controller.signal })) as SubmitResult | undefined | void;
      if (controller.signal.aborted) return false;
      const received = result && typeof result === 'object' ? result : undefined;
      let dropped = 0;
      if (received?.errors) dropped = attachServerErrors(received.errors, snapshot, keysSnapshot);
      const formError = message(received?.formError) ?? (dropped > 0 ? (config.messages?.staleErrors?.(dropped) ?? `${dropped} message${dropped === 1 ? '' : 's'} from the server no longer apply because those fields changed.`) : undefined);
      setMeta({ droppedErrors: dropped, formError });
      if (received?.errors && errors.size > 0) {
        focusFirstInvalid();
        return false;
      }
      return formError === undefined;
    } catch (error) {
      if (!controller.signal.aborted) setMeta({ submitError: error, formError: config.messages?.validationFailed ?? 'The form could not be submitted. Please try again.' });
      return false;
    } finally {
      if (submitController === controller) submitController = undefined;
      if (!controller.signal.aborted) setMeta({ submitting: false });
    }
  }

  function submit(): Promise<boolean> {
    if (!submitting) {
      const run: Promise<boolean> = runSubmit().finally(() => {
        if (submitting === run) submitting = undefined;
      });
      submitting = run;
    }
    return submitting;
  }

  return {
    subscribe: emitter.subscribe,
    configure(next: StoreConfig) {
      config = next;
    },
    // reading
    getValues: () => values,
    getInitialValues: () => initial,
    getValue,
    getErrors,
    getMeta: () => meta,
    getError: (path: string) => errors.get(idFor(requirePath(path))),
    isTouched: (path: string) => touched.has(idFor(requirePath(path))),
    isDirty: (path?: string) => (path === undefined ? !isEqual(values, initial) : !isEqual(getValue(path), getIn(initial, requirePath(path)))),
    keysOf(path: string) {
      const segments = requirePath(path);
      const current = getIn(values, segments);
      return Array.isArray(current) ? keysFor(idFor(segments), current.length).slice() : [];
    },
    idOf: (path: string) => idFor(requirePath(path)),
    elementOf: (path: string) => elements.get(idFor(requirePath(path))),
    // versions, for hooks
    versionOf,
    fieldVersion: (path: string) => {
      const id = idFor(requirePath(path));
      return versionOf('v', id) + versionOf('e', id) + versionOf('t', id);
    },
    valueVersion: (path: string) => versionOf('v', idFor(requirePath(path))),
    allValuesVersion: () => valuesVersion + structure,
    errorsVersion: () => errorsVersion + structure,
    metaVersion: () => metaVersion,
    // writing
    setValue,
    setError: (path: string, text: string | undefined) => setError(idFor(requirePath(path)), message(text)),
    touch,
    blur,
    reset,
    resetField,
    reinitialize,
    ...lists,
    // checking and sending
    validateField,
    validate,
    submit,
    register,
    focusFirstInvalid,
    focusField,
    isSubmitting: () => submitting !== undefined,
    sent: () => lastSent,
    abortSubmit() {
      submitController?.abort();
      controllers.forEach((c) => c.abort());
    },
  };
}

export type FormStore<Values extends object = object> = ReturnType<typeof createFormStore<Values>>;
