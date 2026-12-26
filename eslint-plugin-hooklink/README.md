# @koiwu/eslint-plugin-hooklink

ESLint rules for the Hooklink packages. Each one catches a mistake that compiles and looks right, at the moment it
is written, whether a person or a coding agent wrote it. The first rules, and `state-switch-options` and `stream-live-region`, are named after the trap ids in each
package's `docs/spec.json`, so the spec, this plugin and `hooklink check` name a mistake the same way; the others
read the spec itself.

New in Hooklink 1.6.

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
that ESLint can use for your files, such as `typescript-eslint` for TypeScript. A rule that looks for a Hooklink
export finds it under another name too: through a namespace import (`import * as forms from …`) or a variable set
from it.

## Presets

| Preset | Use it for |
| --- | --- |
| `recommended` | Every project. Errors only for code that gives wrong numbers or crashes; the rest are warnings, which still show in the editor and in an agent's lint output without blocking a first build. `hooklink init` turns this one on. |
| `strict` | A team that wants CI to enforce every rule: all of them are errors. |

```js
export default [hooklink.configs.strict];
```

## Rules

| Rule | In `recommended` | What it catches |
| --- | --- | --- |
| [`decimal-without-scale`](#decimal-without-scale) | error | A decimal column with no scale |
| [`sum-as-number`](#sum-as-number) | error | A sum or mean from the data engine turned into a JavaScript number |
| [`no-browser-only-in-ssr`](#no-browser-only-in-ssr) | error | A Hooklink hook called in a React Server Component |
| [`no-web-only-in-native`](#no-web-only-in-native) | error | A web-only export in React Native code |
| [`state-switch-options`](#state-switch-options) | error | A `StateSwitch` with fewer than 2 or more than 7 options, which throws |
| [`inspector-in-production`](#inspector-in-production) | warn | `inspector.enable()` outside a development-only check |
| [`no-deep-import`](#no-deep-import) | warn | An import from a package's own files instead of its entry points |
| [`missing-stylesheet`](#missing-stylesheet) | warn | Components used without their stylesheet |
| [`native-needs-changes`](#native-needs-changes) | warn | An export that needs changes to work in React Native |
| [`prefer-use-debounce`](#prefer-use-debounce) | warn | A debounce written by hand in `useEffect` |
| [`prefer-built-in-hook`](#prefer-built-in-hook) | warn | An interval, event listener, media query or saved state written by hand |
| [`no-deprecated`](#no-deprecated) | warn | An export the spec marks as deprecated |
| [`stream-live-region`](#stream-live-region) | warn | Streamed text that Hooklink speaks, shown inside a live region as well |

In `strict`, every rule is an error.

`no-browser-only-in-ssr`, `no-web-only-in-native`, `native-needs-changes`, `no-deep-import`, `no-deprecated` and
`prefer-built-in-hook` read the specs the project has installed (`node_modules/@koiwu/*/docs/spec.json`), so they
follow the version in use. A package without a spec, such as core 1.5 or older, is left alone by them.

### decimal-without-scale

A `decimal` column with no `scale` has its scale guessed from the first rows, and later values with more places
are invalid and left out of sums. Reports `{ type: 'decimal' }` with no `scale`, the shorthand
`columns: { amount: 'decimal' }`, and `setColumnType(name, 'decimal')`.

```ts
openFile(file, { columns: { amount: { type: 'decimal' } } }); // reported
openFile(file, { columns: { amount: { type: 'decimal', scale: 2 } } }); // fine
source.setColumnType?.('amount', 'decimal'); // reported
```

Other code uses `type: 'decimal'` too, so an object is read only where it declares a column: under `columns`, passed
to `openFile()` or `setColumnType()`, typed as `ColumnSpec` or `ColumnType`, or held in a variable that is named
after columns or ends up in one of those places. Only files that import the data or AI package, and `openFile()`
calls, are checked. A spread of an object written in place is read; a spread of anything else could carry the
`scale`, so it isn't reported.

### sum-as-number

Sums and means come back from `@koiwu/react-hooklink-data` (and `@koiwu/react-hooklink-ai/data`) as exact text.
`Number(stats.sum)`, `Number.parseFloat(stats.mean)`, `Math.round(stats.sum)` or `+stats.sum` rounds them. The rule
follows the value through a fallback such as `?? '0'`, a condition, a type assertion, `String()` and a `const`. Only
files that import one of those packages are checked.

### inspector-in-production

`inspector.enable()` copies the values your hooks hold, cookies and saved data included. It has to sit inside a
check your bundler removes from production builds: `import.meta.env.DEV`, `process.env.NODE_ENV` or `__DEV__`.
A `const` set from such a check, such as `const isDev = import.meta.env.DEV`, counts too.

```ts
import { inspector } from '@koiwu/react-hooklink';

if (import.meta.env.DEV) inspector.enable(); // fine
```

### state-switch-options

`StateSwitch` shows 2 to 7 states and throws a `RangeError` with fewer or more, so the page breaks when it renders.
Reports an `options` list written out in place with too few or too many items. A list built elsewhere isn't counted.

```tsx
import { StateSwitch } from '@koiwu/react-hooklink-ui/forms';

<StateSwitch label="Heating" options={[{ value: 'on', label: 'On' }]} />; // reported: one option
```

For more than 7 states, use a `Select` or a `RadioGroup`.

### stream-live-region

`StreamingText` and `useStreamAnnouncer` speak streamed text in whole sentences. Shown inside an element with
`aria-live`, or with the role `alert`, `status` or `log`, the same text is read again, token by token. Reports
`StreamingText` inside such an element (unless it has `announce="off"`), and text passed to `useStreamAnnouncer` that
is shown inside one.

```tsx
import { useStreamAnnouncer } from '@koiwu/react-hooklink-ai';

export function Answer({ text, status }) {
  useStreamAnnouncer(text, { status });
  return <p aria-live="polite">{text}</p>; // reported: show it in a plain <p>
}
```

### missing-stylesheet

Components from `@koiwu/react-hooklink-ui/forms`, `/table` and `/charts`, and from `@koiwu/react-hooklink-ai`, are
unstyled without `forms.css`, `table.css`, `charts.css` or `styles.css`. Reports a file that imports components from
one of them and doesn't import its stylesheet. Hooks, constants and types don't count: the package's installed spec
says which names are components. Without a spec, capitalised names count, except ones ending in `Props`.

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

Uses each export's `platforms.reactNative` from the spec, which comes from the React Native check in issue 22,
and reports the exports that are web only. Exports that work with a change are `native-needs-changes`.
A file counts as React Native code when it imports `react-native`, is named `*.native.*`, `*.ios.*` or
`*.android.*`, or the settings say `hooklink: { platform: 'react-native' }`. Hooklink doesn't support React Native
yet; this keeps code that can't work there out of a native app.

```tsx
import { View } from 'react-native';
import { useLocalStorage } from '@koiwu/react-hooklink'; // reported: web only, there is no localStorage
import { useDebounce } from '@koiwu/react-hooklink'; // fine: works in React Native
```

### native-needs-changes

The same check as `no-web-only-in-native`, for exports that work in React Native with a change, which the message
names, such as using `onChangeText` with `useForm`. A warning, since the code can work.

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

## What the rules can't see

Each rule reads one file, without type information or the flow of data between files. So a value that arrives
from elsewhere, such as options built in another module, a column spec passed in as a prop or a sum handed to a
helper, isn't followed. No report doesn't mean the code is right: `hooklink check` adds a type check and an
accessibility test, and each package's `AGENTS.md` lists the traps.

## Tests

```sh
cd eslint-plugin-hooklink && npm test
```

Besides each rule's own cases, the tests run every rule over every `@example` in the four packages' specs, since
those are the code agents copy.
