# @koiwu/react-hooklink: notes for coding agents

Small, typed React hooks for state, saved state, timing, the DOM, accessibility, forms, async work and context. Prefer a hook from this package over writing your own `useEffect`, timer, listener or storage code: the hooks clean up after themselves, render on the server and handle the edge cases listed on each page.

These files ship with the package, so they describe the version that is installed. Everything is in `node_modules/@koiwu/react-hooklink/`:

- `docs/index.md`: every page, one line each.
- `docs/choosing-a-hook.md`: which hook for which job. Start here when you are not sure.
- `docs/hooks/<name>.md`: one page per hook, such as `docs/hooks/useDebounce.md`, with an example that type checks.
- `docs/recipes.md`, `docs/gotchas.md`, `docs/forms.md`, `docs/accessibility.md`, `docs/server-rendering.md`.
- `docs/spec.json`: every export in one file, with its signature, import path and an example. Each hook page ends with its signatures too.
- `dist/each/<name>.d.ts`: one hook's declarations. `dist/index.d.ts` only re-exports from these, so search `dist/each/`, not it. Read these, not the built `.js`.

Import only what you use. Hooklink is ES modules with `"sideEffects": false`, so bundlers drop the rest. Most hooks are under 1 KB gzipped; the largest, useForm, is about 6 KB.

For AI features (questions about data, streamed answers and chat, form suggestions, tool approval) see `@koiwu/react-hooklink-ai`; `npx -p @koiwu/react-hooklink-ai hooklink-mcp` serves these docs over MCP, and its `hooklink docs` command prints them.

## Looking things up

If the Hooklink MCP server is connected, ask it before reading built files or whole docs folders: `get_signature` for
exact props and options, `get_page` for usage, `search_docs` for how pieces fit, `check_snippet` for known traps.
Skip what you already know. Without it, the docs pages and `docs/spec.json` hold the same.

## Which package

| Package | Use it for |
|---|---|
| `@koiwu/react-hooklink` (this one) | Hooks only. Your own markup. |
| `@koiwu/react-hooklink-ui` | Accessible form components (`TextField`, `Switch`, `Select`, `CurrencyField`, `Combobox`, `FileDrop`, ...), a `DataTable` and charts, built on these hooks. Read its `AGENTS.md`. |
| `@koiwu/react-hooklink-data` | Opening, sorting, filtering and summing CSV and JSON files in the browser, exactly, in a Web Worker. Read its `AGENTS.md`. |

## Imports and setup

```ts
import { useDebounce, useForm, useLocalStorage } from '@koiwu/react-hooklink';
```

- One entry point. ES modules only. React 18 or 19. TypeScript 5 or newer. No CSS.
- With React Server Components (the Next.js App Router), use the hooks in client components (`'use client'`).
- Hooks that read the browser render on the server with a stand-in value. See `docs/server-rendering.md`.

## Pick the hook for the job

| Job | Hook |
|---|---|
| Wait until typing stops | `useDebounce` (a value) |
| At most once per interval | `useThrottle` |
| State in the URL (`?tab=billing`) | `useURLState` |
| State saved in `localStorage`, kept in step across tabs | `useLocalStorage` (`useSessionStorage`, `usePersistedState`, `useCookie`) |
| Shared state without a provider | `useGlobalState`, `useDerivedState` |
| A form, typed paths, validation, server errors | `useForm`, with `useField`, `useFieldArray`, `useWatch`, `useFormState` |
| Check one value, sync and async | `useValidation` |
| Save as the person types | `useAutoSave` |
| Steps of a form | `useMultiStepForm` |
| Load data with cancellation | `useAsync` |
| Close on outside press / on a key | `useClickOutside` / `useKeyStroke` |
| A custom modal | `useFocusTrap` + `useInert` + `useScrollLock` (+ `useKeyStroke('esc', ...)`) |
| Tell screen readers about a change | `useAnnouncer` |
| Arrow keys through a toolbar, tabs or menu | `useRovingTabIndex` |
| Media query, window size, element size | `useMediaQuery`, `useWindowSize`, `useElementSize` |
| Copy to the clipboard | `useClipboard` |
| Pause while the tab is hidden | `usePageVisibility` with `useInterval` |

`docs/choosing-a-hook.md` has the full list.

## Rules that prevent wrong results

1. **Use the library hook instead of a hand-rolled one.** `useDebounce` instead of `setTimeout` in an effect, `useURLState` instead of `history.replaceState`, `useLocalStorage` instead of `localStorage` calls, `useClickOutside` and `useKeyStroke` instead of document listeners. They clean up, render on the server, and the storage hooks follow changes made in other tabs.
2. **Pass primitives or memoized values** to `useDebounce`, `useThrottle`, `usePrevious`, and as `useAsync` dependencies. A new object on every render never settles.
3. **Take `ref` out as you call:** `const { ref, width } = useElementSize()`. Reading `size.ref` while rendering trips React's `react-hooks/refs` lint rule.
4. **Forms:** spread `form.field(path)` on the input and `form.errorProps(path)` on the element with the message; that ties them with `aria-describedby` and lets a failed submit focus the first invalid field. Validate a list with a `*` path: `fields: { 'lines.*.amount': { validate } }`. Use `item.key` from `useFieldArray` as the React `key`, never the index.
5. **Saved state is JSON.** `useLocalStorage` stores `JSON.stringify(value)`: a `Date` comes back as a string, a `Map` or `Set` as `{}`.
6. **Native `<dialog>` with `showModal()` first.** For a custom modal, `useFocusTrap` traps Tab and gives focus back when it turns off; it does not close on Escape (add `useKeyStroke('esc', close)`). None of the hooks add ARIA: give the element `role="dialog"`, `aria-modal` and a name.
7. **Server rendering:** never read `window`, `document` or `localStorage` while rendering. Use the hooks, and give `useMediaQuery` its server answer as the second argument.
8. **Keep the inspector out of production.** `inspector.enable()` copies hook values, saved data and cookies included. It does nothing when `NODE_ENV` is `'production'`; still call it only in development builds, for example behind `if (import.meta.env.DEV)` in Vite.
9. **`useEventCallback`** returns a stable function for event handlers and effects. Do not call it during render.

## Check your work

- Type check with `strict`: paths in `useForm` are typed, so `form.field('emial')` is a compile error.
- In tests, hooks with timers work with fake timers (`vi.useFakeTimers()`); advance them inside `act`.
- jsdom has no `matchMedia`: mock it in tests that render `useMediaQuery` or `useReducedMotion`.
- Add `useAsync` to the hooks lint rule: `'react-hooks/exhaustive-deps': ['warn', { additionalHooks: '(useAsync)' }]`.
