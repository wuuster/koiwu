import { useCallback, useSyncExternalStore } from 'react';
import { createEmitter } from './createEmitter';

export interface CookieOptions {
  /** Lifetime in seconds. Without it the cookie ends with the browser session. */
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
  const prefix = `${name}=`;
  const entry = document.cookie.split('; ').find((part) => part.startsWith(prefix));
  if (entry === undefined) return undefined;

  const value = entry.slice(prefix.length);
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function write(name: string, value: string, options: CookieOptions) {
  const { maxAge, path = '/', domain, sameSite = 'Lax', secure } = options;
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, `SameSite=${sameSite}`];
  if (maxAge !== undefined) parts.push(`Max-Age=${maxAge}`);
  if (domain) parts.push(`Domain=${domain}`);
  if (secure || sameSite === 'None') parts.push('Secure');

  document.cookie = parts.join('; ');
  changes.emit();
}

/**
 * Reads, sets and removes a cookie. Changes made through this hook update every
 * component using it; changes made elsewhere show up on the next render.
 * `HttpOnly` cookies are invisible to JavaScript, so this is not for auth tokens.
 *
 * Pass `serverValue` when server rendering, using the cookie from the request.
 * To remove a cookie, give the same `path` and `domain` it was set with.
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

  return [value, set, remove];
}
