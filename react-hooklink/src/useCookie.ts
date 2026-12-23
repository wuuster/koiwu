import { useCallback, useSyncExternalStore } from 'react';
import { createEmitter } from './createEmitter';
import { useInspectable } from './inspect';

export interface CookieOptions {
  /** Lifetime in seconds, rounded down. Without it the cookie ends with the browser session. */
  maxAge?: number;
  /** Defaults to `/`. */
  path?: string;
  domain?: string;
  /** Defaults to `Lax`. `None` also turns `secure` on. */
  sameSite?: 'Strict' | 'Lax' | 'None';
  /** Send over HTTPS only. */
  secure?: boolean;
}

// The annotation lets apps that never use this hook leave it out.
const changes = /* @__PURE__ */ createEmitter();

function read(name: string): string | undefined {
  let cookies: string;
  try {
    cookies = document.cookie;
  } catch {
    // A sandboxed frame is not allowed to look.
    return undefined;
  }

  const prefix = `${name}=`;
  const entry = cookies.split('; ').find((part) => part.startsWith(prefix));
  if (entry === undefined) return undefined;

  const value = entry.slice(prefix.length);
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function refuse(what: string, text: string): never {
  throw new Error(`useCookie: the ${what} ${JSON.stringify(text)} is not allowed`);
}

// A `;` or a control character would start another attribute, so that text
// built from user input could widen where the cookie is sent.
function check(what: string, text: string, alsoNot = '') {
  const unsafe = [...text].some(
    (char) => char === ';' || char === alsoNot || char < ' ' || char === '\x7f',
  );
  if (unsafe) refuse(what, text);
}

// Browsers skip a Max-Age that is not written as a whole number, which would
// leave a cookie lasting only for the session.
function wholeSeconds(maxAge: number) {
  // Number.isFinite is false for text and null, which Math.floor would convert.
  const seconds = Number.isFinite(maxAge) ? Math.floor(maxAge) : NaN;
  if (!Number.isSafeInteger(seconds)) refuse('maxAge', String(maxAge));
  return seconds;
}

function write(name: string, value: string, options: CookieOptions) {
  const { maxAge, path = '/', domain, sameSite = 'Lax', secure } = options;
  check('name', name, '=');
  check('path', path);
  check('domain', domain ?? '');
  check('sameSite', sameSite);
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, `SameSite=${sameSite}`];
  if (maxAge !== undefined) parts.push(`Max-Age=${wholeSeconds(maxAge)}`);
  if (domain) parts.push(`Domain=${domain}`);
  if (secure || sameSite === 'None') parts.push('Secure');

  try {
    document.cookie = parts.join('; ');
  } catch {
    // A sandboxed frame is not allowed to save, so the value stays as it was.
  }
  changes.emit();
}

/**
 * Reads, sets and removes a cookie. Changes made through this hook update every
 * component using it; changes made elsewhere show up on the next render.
 * `HttpOnly` cookies are invisible to JavaScript, so this is not for auth tokens.
 * Where cookies are blocked, the value stays `undefined`.
 *
 * Pass `serverValue` when server rendering, using the cookie from the request.
 * To remove a cookie, give the same `path` and `domain` it was set with.
 *
 * @example
 * ```tsx
 * import { useCookie } from '@koiwu/react-hooklink';
 *
 * export function Language() {
 *   const [language, setLanguage, removeLanguage] = useCookie('language');
 *
 *   return (
 *     <>
 *       <p>Language: {language ?? 'not set'}</p>
 *       <button onClick={() => setLanguage('en', { maxAge: 60 * 60 * 24 * 365 })}>English</button>
 *       <button onClick={() => removeLanguage()}>Clear</button>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useCookie.md
 */
export function useCookie(
  name: string,
  serverValue?: string,
): readonly [
  string | undefined,
  (value: string, options?: CookieOptions) => void,
  (options?: CookieOptions) => void,
] {
  const value = useSyncExternalStore(
    changes.subscribe,
    () => read(name),
    () => serverValue,
  );

  const set = useCallback(
    (next: string, options: CookieOptions = {}) => write(name, next, options),
    [name],
  );
  const remove = useCallback(
    (options: CookieOptions = {}) => write(name, '', { ...options, maxAge: 0 }),
    [name],
  );

  useInspectable('useCookie', value, name);

  return [value, set, remove];
}
