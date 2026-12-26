import { useEffect, useState } from 'react';
import { createEmitter } from './createEmitter';

/**
 * Experimental: the groundwork for Hooklink DevTools. It may change in any
 * release and is not covered by semantic versioning. It only reports: what it
 * hands out are copies, so nothing done to them reaches your app. While it is
 * on, those copies hold whatever your hooks do, cookies and saved values
 * included, so turn it on only in development.
 */
export interface InspectEntry {
  id: number;
  /** The hook that holds the value, such as `'useBoolean'`. */
  hook: string;
  /** The `label` option, or the key or name the hook was given. */
  label: string | undefined;
  value: unknown;
}

const entries = /* @__PURE__ */ new Map<number, InspectEntry>();
const changes = /* @__PURE__ */ createEmitter();
let enabled = false;
let lastId = 0;
const nextId = () => ++lastId;

// A copy of what an object holds under a name, on itself or inherited. A getter
// could do anything when read, so it is only named.
function held(value: object, name: string, seen: Map<object, unknown>): unknown {
  const property = Object.getOwnPropertyDescriptor(value, name);
  if (property) return 'value' in property ? copy(property.value, seen) : '[accessor]';
  const parent = Object.getPrototypeOf(value) as object | null;
  return parent && held(parent, name, seen);
}

// A copy to show, sharing nothing with the value the app is using.
function copy(value: unknown, seen: Map<object, unknown>): unknown {
  if (typeof value === 'function') return '[function]';
  if (typeof value !== 'object' || value === null) return value;
  // These lead all over the page, so they are only named.
  if (typeof window !== 'undefined' && value === window) return '[window]';
  if (typeof Node !== 'undefined' && value instanceof Node) return `[${value.nodeName}]`;
  // A React element leads into React's own workings.
  if ('$$typeof' in value) return '[React element]';
  if (value instanceof Date) return new Date(value);

  const made = seen.get(value);
  if (made !== undefined) return made;

  if (value instanceof Error) {
    const error: Record<string, unknown> = {};
    seen.set(value, error);
    error.name = held(value, 'name', seen);
    error.message = held(value, 'message', seen);
    return error;
  }
  // Maps and Sets are read through their own methods, so that nothing a page put
  // on one of them, such as a getter for how it is walked, is run.
  if (value instanceof Map) {
    const map = new Map<unknown, unknown>();
    seen.set(value, map);
    Map.prototype.forEach.call(value, (item: unknown, key: unknown) => {
      map.set(copy(key, seen), copy(item, seen));
    });
    return map;
  }
  if (value instanceof Set) {
    const set = new Set<unknown>();
    seen.set(value, set);
    Set.prototype.forEach.call(value, (item: unknown) => {
      set.add(copy(item, seen));
    });
    return set;
  }

  const result: object = Array.isArray(value) ? new Array(value.length) : {};
  seen.set(value, result);
  for (const key of Object.keys(value)) {
    const property = Object.getOwnPropertyDescriptor(value, key);
    // Defining, not assigning, so a key such as `__proto__` stays a plain key.
    Object.defineProperty(result, key, {
      // An accessor could do anything when read, so it is only named.
      value: property && 'value' in property ? copy(property.value, seen) : '[accessor]',
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return result;
}

// One value that cannot be copied is not allowed to hide the others.
function show(value: unknown): unknown {
  try {
    return copy(value, new Map());
  } catch {
    return '[unreadable]';
  }
}

// Bundlers replace `process.env.NODE_ENV` with text. Without one there may be no `process` at all.
declare const process: { env: { NODE_ENV?: string } };
const inProduction = () => {
  try {
    return process.env.NODE_ENV === 'production';
  } catch {
    return false;
  }
};

/**
 * Lists the values hooks hold, for development tools.
 *
 * @example
 * import { inspector } from '@koiwu/react-hooklink';
 *
 * // Your bundler replaces this, so a production build leaves the call out.
 * declare const process: { env: { NODE_ENV?: string } };
 *
 * // Call it before the app renders.
 * if (process.env.NODE_ENV !== 'production') inspector.enable();
 */
export const inspector = {
  /**
   * Hooks report nothing until this is called, so call it before the app renders. In a production build
   * (`NODE_ENV` is `'production'`) it does nothing, so hook values are never copied there.
   */
  enable(): void {
    if (!inProduction()) enabled = true;
  },
  disable(): void {
    enabled = false;
    entries.clear();
    changes.emit();
  },
  entries: (): InspectEntry[] =>
    [...entries.values()].map((entry) => ({ ...entry, value: show(entry.value) })),
  subscribe: (listener: () => void) => changes.subscribe(listener),
};

/** Internal: called by every hook that holds a value. */
export function useInspectable(hook: string, value: unknown, label?: string): void {
  const [id] = useState(nextId);

  useEffect(() => {
    if (!enabled) return;

    // Stay quiet when nothing changed, so a viewer re-rendering cannot loop.
    const last = entries.get(id);
    if (last && Object.is(last.value, value) && last.label === label) return;

    entries.set(id, { id, hook, label, value });
    changes.emit();
  });

  useEffect(
    () => () => {
      if (entries.delete(id)) changes.emit();
    },
    [id],
  );
}
