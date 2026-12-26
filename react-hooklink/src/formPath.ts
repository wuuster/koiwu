// Field paths such as `payments.0.amount`: parsed once into segments, then read and written
// without ever touching a prototype. Internal; the types are exported from the package.

/** A value that has no fields of its own to name in a path. */
type Leaf = string | number | boolean | bigint | symbol | null | undefined | Date | Blob | ((...args: never[]) => unknown);

// Counts depth down one step at a time. `never` means "stop and use plain strings".
type Down = [never, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/**
 * Every path to a field of `T`, such as `'address.city'` or `'payments.0.amount'`.
 * Past `Depth` levels (default 8) it falls back to `string`, which keeps the
 * type checker fast for very large or recursive types.
 */
export type Path<T, Depth extends number = 8> = [Depth] extends [never]
  ? string
  : 0 extends 1 & T
    ? string
    : T extends Leaf
      ? never
      : T extends readonly (infer Item)[]
        ? `${number}` | (Item extends Leaf ? never : `${number}.${Path<Item, Down[Depth]>}`)
        : {
            [Key in keyof T & string]: NonNullable<T[Key]> extends Leaf
              ? Key
              : Key | `${Key}.${Path<NonNullable<T[Key]>, Down[Depth]>}`;
          }[keyof T & string];

type Step<T, Key extends string> =
  T extends readonly (infer Item)[]
    ? Key extends `${number}`
      ? Item
      : never
    : Key extends keyof T
      ? T[Key]
      : never;

/** The type of the value at `P` in `T`. `unknown` when `P` is only known to be a string. */
export type PathValue<T, P extends string> = string extends P
  ? unknown
  : P extends `${infer Head}.${infer Rest}`
    ? PathValue<Step<NonNullable<T>, Head>, Rest>
    : Step<NonNullable<T>, P>;

/**
 * Thrown when a path cannot be used: a bad segment, or a place a value cannot be written.
 *
 * @example
 * import { FormPathError, useForm } from '@koiwu/react-hooklink';
 *
 * export function Lines() {
 *   const form = useForm({ initialValues: { lines: [{ note: '' }] } });
 *
 *   const note = (index: number) => {
 *     try {
 *       form.setValue(`lines.${index}.note`, 'Call first');
 *     } catch (error) {
 *       // There is no item before this one yet. Anything else is a real failure.
 *       if (!(error instanceof FormPathError)) throw error;
 *     }
 *   };
 *
 *   return (
 *     <button type="button" onClick={() => note(3)}>
 *       Note the fourth line
 *     </button>
 *   );
 * }
 */
export class FormPathError extends Error {
  constructor(message: string) {
    super(`Hooklink form: ${message}`);
    this.name = 'FormPathError';
  }
}

const BLOCKED = /* @__PURE__ */ new Set(['__proto__', 'constructor', 'prototype']);
const INDEX = /^(?:0|[1-9][0-9]{0,8})$/;
export const MAX_PATH_LENGTH = 512;
export const MAX_PATH_SEGMENTS = 32;

export const isIndex = (segment: string) => INDEX.test(segment);

/** Splits a path into segments, or returns `undefined` when it is not safe to use. */
export function parsePath(path: string): string[] | undefined {
  if (typeof path !== 'string' || path === '' || path.length > MAX_PATH_LENGTH) return undefined;
  const segments = path.split('.');
  if (segments.length > MAX_PATH_SEGMENTS) return undefined;
  for (const segment of segments) {
    if (segment === '' || BLOCKED.has(segment)) return undefined;
  }
  return segments;
}

/** Like `parsePath`, but a path that cannot be used throws, so a typo is not silent. */
export function requirePath(path: string): string[] {
  const segments = parsePath(path);
  if (!segments) {
    const shown = typeof path === 'string' && path.length <= 60 ? `"${path}"` : 'this path';
    throw new FormPathError(
      `${shown} is not a usable field path. Use names joined by dots, such as "address.city" or "items.0.name"; empty parts and the names __proto__, constructor and prototype are refused, and paths are limited to ${MAX_PATH_SEGMENTS} parts.`,
    );
  }
  return segments;
}

const isPlain = (value: object) => {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/** Reads through own properties only. Anything missing is `undefined`. */
export function getIn(root: unknown, segments: readonly string[]): unknown {
  let current = root;
  for (const segment of segments) {
    if (typeof current !== 'object' || current === null) return undefined;
    if (Array.isArray(current)) {
      if (!isIndex(segment)) return undefined;
      current = (current as unknown[])[Number(segment)];
    } else {
      if (!Object.hasOwn(current, segment)) return undefined;
      current = (current as Record<string, unknown>)[segment];
    }
  }
  return current;
}

function setAt(node: unknown, segments: readonly string[], depth: number, value: unknown): unknown {
  if (depth === segments.length) return value;
  const key = segments[depth] as string;
  const base = node ?? (isIndex(key) ? [] : {});

  if (typeof base !== 'object') {
    throw new FormPathError(`"${segments.slice(0, depth).join('.')}" holds a ${typeof base}, so "${key}" cannot be set inside it.`);
  }
  if (Array.isArray(base)) {
    if (!isIndex(key)) {
      throw new FormPathError(`"${segments.slice(0, depth).join('.')}" is a list, so "${key}" is not a usable position in it.`);
    }
    const index = Number(key);
    if (index > base.length) {
      throw new FormPathError(`There is no item ${index - 1} yet, so item ${index} cannot be set. Append items in order.`);
    }
    const copy = (base as unknown[]).slice();
    copy[index] = setAt(copy[index], segments, depth + 1, value);
    return copy;
  }
  if (!isPlain(base)) {
    throw new FormPathError(`"${segments.slice(0, depth).join('.')}" is not a plain object, so "${key}" cannot be set inside it.`);
  }
  const record = base as Record<string, unknown>;
  const copy: Record<string, unknown> = { ...record };
  copy[key] = setAt(Object.hasOwn(record, key) ? record[key] : undefined, segments, depth + 1, value);
  return copy;
}

/** A copy of `root` with `value` written at the path. Nothing is changed in place. */
export function setIn<T>(root: T, segments: readonly string[], value: unknown): T {
  return setAt(root, segments, 0, value) as T;
}

/** Whether two values hold the same data: plain objects, lists, dates and primitives. */
export function isEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => isEqual(item, b[index]));
  }
  if (!isPlain(a) || !isPlain(b)) return false; // files, maps and the like are equal only if they are the same object
  const left = Object.keys(a);
  if (left.length !== Object.keys(b).length) return false;
  return left.every((key) => Object.hasOwn(b, key) && isEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}
