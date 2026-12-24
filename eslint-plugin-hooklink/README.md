# @koiwu/eslint-plugin-hooklink

ESLint rules for the Hooklink packages. Each one catches a mistake that compiles, looks right and gives a wrong
result, at the moment it is written, whether a person or a coding agent wrote it. The rule names are the trap ids
in each package's `docs/spec.json`, so the spec, this plugin and `hooklink check` name a mistake the same way.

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

## Tests

```sh
cd eslint-plugin-hooklink && npm test
```

Besides each rule's own cases, the tests run every rule over every `@example` in the four packages' specs, since
those are the code agents copy.
