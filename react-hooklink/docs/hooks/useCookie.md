<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useCookie

Reads, sets and removes a cookie. Returns `[value, set, remove]`. Options for `set` are `maxAge` (seconds), `path`, `domain`, `sameSite` and `secure`. To remove a cookie, pass the same `path` and `domain` you set it with.

Changes made through the hook update every component using it. `HttpOnly` cookies are invisible to JavaScript, so this is not for auth tokens.

Where cookies are blocked, the value stays `undefined`. Setting or removing throws if the name, path, domain or `sameSite` contains `;` or a control character, or the name contains `=`. Setting also throws on a `maxAge` that cannot be written as whole seconds, such as `NaN` or `Infinity`; a fraction is rounded down.

```tsx
import { useCookie } from '@koiwu/react-hooklink';

export function Language() {
  const [language, setLanguage, removeLanguage] = useCookie('language');

  return (
    <>
      <p>Language: {language ?? 'not set'}</p>
      <button onClick={() => setLanguage('en', { maxAge: 60 * 60 * 24 * 365 })}>English</button>
      <button onClick={() => removeLanguage()}>Clear</button>
    </>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useCookie(name: string, serverValue?: string): readonly [
    string | undefined,
    (value: string, options?: CookieOptions) => void,
    (options?: CookieOptions) => void
]

interface CookieOptions {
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
```
