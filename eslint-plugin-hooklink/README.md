# @koiwu/eslint-plugin-hooklink

ESLint rules for the Hooklink packages. Each one catches a mistake that compiles and looks right, at the moment it
is written, whether a person or a coding agent wrote it. The first rules are named after the trap ids in each
package's `docs/spec.json`, so the spec, this plugin and `hooklink check` name a mistake the same way; the others
read the spec itself.

New in Hooklink 1.6. It is not on npm yet.

## Install

```sh
npm install --save-dev @koiwu/eslint-plugin-hooklink
```

```js
// eslint.config.js
import hooklink from '@koiwu/eslint-plugin-hooklink';

export default [
  // ...your other configs
  hooklink.configs.recommended,
];
```

The rules read the import statements in each file, so they need no type information and work with any parser
that ESLint can use for your files, such as `typescript-eslint` for TypeScript.

## Rules

| Rule | In `recommended` | What it catches |
| --- | --- | --- |
| [`decimal-without-scale`](#decimal-without-scale) | error | A decimal column with no scale |
| [`sum-as-number`](#sum-as-number) | error | A sum or mean from the data engine turned into a JavaScript number |
| [`inspector-in-production`](#inspector-in-production) | error | `inspector.enable()` outside a development-only check |
| [`missing-stylesheet`](#missing-stylesheet) | warn | Components used without their stylesheet |
| [`prefer-use-debounce`](#prefer-use-debounce) | warn | A debounce written by hand in `useEffect` |
| [`no-web-only-in-native`](#no-web-only-in-native) | error | A web-only export in React Native code, or one that needs changes there |
| [`no-browser-only-in-ssr`](#no-browser-only-in-ssr) | error | A Hooklink hook called in a React Server Component |
| [`no-deep-import`](#no-deep-import) | error | An import from a package's own files instead of its entry points |
| [`no-deprecated`](#no-deprecated) | warn | An export the spec marks as deprecated |
| [`prefer-built-in-hook`](#prefer-built-in-hook) | warn | An interval, event listener, media query or saved state written by hand |

The last five read the specs the project has installed (`node_modules/@koiwu/*/docs/spec.json`), so they follow the
version in use: a package without a spec, such as 1.5 or older, is left alone by the rules that need one.

### decimal-without-scale

A `decimal` column with no `scale` has its scale guessed from the first rows, and later values with more places
are invalid and left out of sums. Reports `{ type: 'decimal' }` with no `scale` beside it, and the shorthand
`columns: { amount: 'decimal' }`.

```ts
openFile(file, { columns: { amount: { type: 'decimal' } } }); // reported
openFile(file, { columns: { amount: { type: 'decimal', scale: 2 } } }); // fine
```

### sum-as-number

Sums and means come back from `@koiwu/react-hooklink-data` (and `@koiwu/react-hooklink-ai/data`) as exact text.
`Number(stats.sum)`, `parseFloat(stats.mean)` or `+stats.sum` rounds them. Only files that import one of those
packages are checked.

### inspector-in-production

`inspector.enable()` copies the values your hooks hold, cookies and saved data included. It has to sit inside a
check your bundler removes from production builds: `import.meta.env.DEV`, `process.env.NODE_ENV` or `__DEV__`.

```ts
import { inspector } from '@koiwu/react-hooklink';

if (import.meta.env.DEV) inspector.enable(); // fine
```

### missing-stylesheet

Components from `@koiwu/react-hooklink-ui/forms`, `/table` and `/charts`, and from `@koiwu/react-hooklink-ai`, are
unstyled without `forms.css`, `table.css`, `charts.css` or `styles.css`. Reports a file that imports components from
one of them and doesn't import its stylesheet. Hooks, constants and type-only imports don't count.

Most apps import each stylesheet once, at the root. List those in the settings, and files that only use the
components aren't reported:

```js
export default [
  hooklink.configs.recommended,
  {
    settings: {
      hooklink: { stylesheets: ['@koiwu/react-hooklink-ui/forms.css', '@koiwu/react-hooklink-ui/table.css'] },
    },
  },
];
```

### prefer-use-debounce

A `useEffect` that, after a `setTimeout`, sets state to one of its own dependencies and clears the timeout in its
cleanup is `useDebounce` written by hand:

```tsx
// reported
useEffect(() => {
  const id = setTimeout(() => setQuery(text), 300);
  return () => clearTimeout(id);
}, [text]);

// the same thing
const query = useDebounce(text, 300);
```

A timeout that runs once (no dependencies), or one that moves to a fixed next step, such as clearing a "Copied"
label, isn't reported.

### no-web-only-in-native

Uses each export's `platforms.reactNative` from the spec, which comes from the React Native check in issue 22:
web only is reported, and so is needs changes, with what to change (turn that off with `{ needsChanges: false }`).
A file counts as React Native code when it imports `react-native`, is named `*.native.*`, `*.ios.*` or
`*.android.*`, or the settings say `hooklink: { platform: 'react-native' }`. Hooklink doesn't support React Native
yet; this keeps code that can't work there out of a native app.

```tsx
import { View } from 'react-native';
import { useLocalStorage } from '@koiwu/react-hooklink'; // reported: web only, there is no localStorage
import { useDebounce } from '@koiwu/react-hooklink'; // fine: works in React Native
```

### no-browser-only-in-ssr

A hook runs only in a client component, so calling one in a React Server Component fails when the page renders.
The spec marks those exports with `client: true`. A file counts as a server component when it has no
`'use client'` and either imports `server-only` or is a Next.js App Router file (`app/**/page`, `layout`,
`template`, `default`, `not-found` or `loading`). Set `hooklink: { serverComponents: true }` to count every file
without `'use client'`, when you scope the rule to your server folders yourself. Components such as `TextField` are
fine there, since the ui package marks them as client components.

```tsx
// app/orders/page.tsx
import { useDebounce } from '@koiwu/react-hooklink';

export default function Page() {
  const q = useDebounce(query, 300); // reported: add 'use client', or move this into a client component
}
```

### no-deep-import

Only the paths in a package's export map are public; the spec lists them as `entries`. Files in `dist/` or
`src/` change between releases. A bundler query such as `?raw` is ignored.

```ts
import { useDataView } from '@koiwu/react-hooklink-data/dist/react.js'; // reported
import { useDataView } from '@koiwu/react-hooklink-data/react'; // fine
```

### no-deprecated

An export with `status: 'deprecated'` in the spec is reported with what to use instead and the release it goes
away in. Under the stability promise it keeps working until then, so this is a warning.

### prefer-built-in-hook

Code that a Hooklink hook already does, suggested only when the installed spec has a hook for it (its `replaces`
field), so it never points to a hook the project's version lacks:

| Pattern | Hook |
| --- | --- |
| A `useEffect` that starts an interval and clears it | `useInterval` |
| A `useEffect` that adds a listener to `window` or `document` and removes it | `useEventListener` |
| `window.matchMedia` read in an effect | `useMediaQuery` |
| `localStorage.getItem` in a `useState` initializer, or `setItem` in an effect | `useLocalStorage` |

```tsx
// reported
useEffect(() => {
  const id = setInterval(tick, 1000);
  return () => clearInterval(id);
}, []);

// the same thing
useInterval(tick, 1000);
```

## Tests

```sh
cd eslint-plugin-hooklink && npm test
```

Besides each rule's own cases, the tests run every rule over every `@example` in the four packages' specs, since
those are the code agents copy.
