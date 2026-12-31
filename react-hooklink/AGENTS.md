# @koiwu/react-hooklink: notes for coding agents

Small, typed React hooks for state, saved state, timing, the DOM, accessibility, forms, async work and context. Prefer one over your own `useEffect`, timer, listener or storage code.

See [recipes](docs/recipes.md) for typed forms and field arrays. For one export, use `get_signature` or search [docs/api.md](docs/api.md) by name and follow only its referenced types and shared props.

```ts
import { useDebounce, useForm, useLocalStorage } from '@koiwu/react-hooklink';
```

Import only what you use. One entry point, ES modules only, React 18 or 19, no CSS. In the Next.js App Router, call hooks in client components.

## Pick the hook for the job

| Job | Hook |
|---|---|
| Wait until typing stops / limit a rate | `useDebounce` / `useThrottle` |
| State in the URL (`?tab=billing`) | `useURLState` |
| State saved in the browser | `useLocalStorage` (`useSessionStorage`, `useCookie`) |
| Shared state without a provider | `useGlobalState` |
| A form, validation, server errors | `useForm`, with `useFieldArray` and `useWatch` |
| Save as the person types / steps of a form | `useAutoSave` / `useMultiStepForm` |
| Load data with cancellation | `useAsync` |
| Close on outside press / a key | `useClickOutside` / `useKeyStroke` |
| A custom modal | `useFocusTrap`, `useInert`, `useScrollLock` |
| Tell screen readers about a change | `useAnnouncer` |
| Media query, window or element size | `useMediaQuery`, `useWindowSize`, `useElementSize` |
| Check one value / arrow keys in a toolbar or menu | `useValidation` / `useRovingTabIndex` |
| Copy to the clipboard / run on a timer, paused in hidden tabs | `useClipboard` / `useInterval` with `usePageVisibility` |

## Forms: what useForm does

In `validate(value, values)`, `value` is unknown. Use `validate: (_, values) => values.email.includes('@') ? undefined : 'Enter an email address'` for a typed email field. Narrow `value` for wildcard paths.

```ts
const form = useForm({
  initialValues: { name: '', hours: '' },
  fields: { name: { validate: (_, values) => (values.name.trim() ? undefined : 'Enter a name') } },
  onSubmit: (values) => save(values),
});
```

- `<form {...form.formProps}>` turns off the browser's checks and handles submit. Every field's `validate` runs; if one returns a message, `onSubmit` is not called and the first invalid field gets focus.
- A field is checked when it loses focus, then on each change while it shows a message.
- With your own input, spread `form.field('path')` on it and `form.errorProps('path')` on the message (`form.errors.path`). The `@koiwu/react-hooklink-ui` fields take `form={form} name="path"` instead.
- Check list items with a `*` path, `fields: { 'lines.*.amount': { validate } }`, and use `item.key` from `useFieldArray` as the React `key`.
- Values are not reset after a submit. Call `form.reset()`, or `form.reset(record)` to edit another record. `form.setValue`, `form.getValues()`, and `useWatch(form, 'path')` to render on a change.
- `onSubmit` may return `{ errors, formError }` to show what a server said.

## Rules that prevent wrong results

1. Pass primitives or memoized values to `useDebounce`, `useThrottle`, `usePrevious` and `useAsync` dependencies.
2. Take `ref` out as you call: `const { ref, width } = useElementSize()`.
3. Saved state is JSON: a `Date` comes back as a string, a `Map` or `Set` as `{}`.
4. Prefer a native `<dialog>` with `showModal()`. The modal hooks add no ARIA: give yours `role="dialog"`, `aria-modal`, a name, and `useKeyStroke('esc', close)`.
5. Never read `window`, `document` or `localStorage` while rendering; give `useMediaQuery` its server answer as the second argument. Do not call a `useEventCallback` function during render.
6. Keep `inspector.enable()` out of production.

## In tests

Hooks with timers work with fake timers inside `act`. jsdom has no `matchMedia`. In the lint rule, add `useAsync`: `'react-hooks/exhaustive-deps': ['warn', { additionalHooks: '(useAsync)' }]`.
