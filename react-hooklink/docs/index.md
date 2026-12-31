<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# @koiwu/react-hooklink docs

> Small, typed React hooks for state, saved state, timing, the DOM, accessibility, forms, async work and context.

These pages ship in the package, so they match the installed version. Paths are relative to `node_modules/@koiwu/react-hooklink/docs/`.

Search [api.md](api.md) for one export and its named types, or use `get_signature`.

## Start here

- [AGENTS.md](../AGENTS.md): read first. What the package is for, imports, rules that prevent wrong results, and how to check your work.
- [@koiwu/react-hooklink API](api.md): Search for the export name, then its named types.
- [Choosing a hook](choosing-a-hook.md): Find the job you have, then read the hook's page in `hooks/`.
- [Recipes](recipes.md): Hooks used together for common jobs.
- [Gotchas](gotchas.md): Mistakes that compile and look right.
- [Getting started](getting-started.md): Install, every hook by group, and what the hooks return.

## Guides

- [Server rendering](server-rendering.md): What every hook returns on the server, where there is no window.
- [Developer tools (experimental)](developer-tools.md): Hooks that hold a value can report it, as groundwork for Hooklink DevTools.
- [Accessibility hooks](accessibility.md): Hooks for focus, announcements, motion and keyboard navigation.
- [Form hooks](forms.md): Hooks for forms with no components attached: you keep your own markup.

## State

- [useBoolean](hooks/useBoolean.md): A true/false value.
- [useObjectState](hooks/useObjectState.md): State for a plain object.
- [useArray](hooks/useArray.md): State for a list.
- [useStateRef](hooks/useStateRef.md): Like `useState`, plus a read-only ref that has the new value as soon as you set it.
- [useResettableState](hooks/useResettableState.md): Like `useState`, plus a way back.
- [usePrevious](hooks/usePrevious.md): The value from before the latest change, or `undefined` before any change.
- [useGlobalState](hooks/useGlobalState.md): Like `useState`, shared by every component that uses the same key.
- [useDerivedState](hooks/useDerivedState.md): Reads something computed from a `useGlobalState` value and re-renders only when that result changes.
- [useStateMachine](hooks/useStateMachine.md): State that changes only along the transitions you list.
- [useLocalStorage](hooks/useLocalStorage.md): Like `useState`, saved in `localStorage` as JSON and kept in step across components and tabs.
- [useSessionStorage](hooks/useSessionStorage.md): Like `useLocalStorage`, but the value lasts only as long as the browser tab.
- [usePersistedState](hooks/usePersistedState.md): Like `useLocalStorage`, with a storage of your choice: anything with `getItem`, `setItem` and `removeItem` that works without waiting.
- [useURLState](hooks/useURLState.md): State kept in a query parameter such as `?tab=billing`, so it can be shared as a link.
- [useCookie](hooks/useCookie.md): Reads, sets and removes a cookie.

## Timing and callbacks

- [useDebounce](hooks/useDebounce.md): Returns a value once it has stopped changing for the given time.
- [useThrottle](hooks/useThrottle.md): Follows a value, but changes at most once per interval.
- [useTimeout](hooks/useTimeout.md): Runs a function once after a delay.
- [useInterval](hooks/useInterval.md): Runs a function repeatedly.
- [useEventCallback](hooks/useEventCallback.md): A function that keeps the same identity but always sees the latest values.

## Browser and DOM

- [useElement](hooks/useElement.md): A callback ref that keeps the DOM node in state, so your component knows when the node appears.
- [useEventListener](hooks/useEventListener.md): Adds an event listener and removes it for you.
- [useClickOutside](hooks/useClickOutside.md): Calls a function when the user presses outside an element.
- [useKeyStroke](hooks/useKeyStroke.md): Calls a function when a key or combination is pressed, such as `'esc'`, `'ctrl+k'` or `['mod+s', '?']`.
- [useScroll](hooks/useScroll.md): The scroll position of the page, or of an element.
- [useMediaQuery](hooks/useMediaQuery.md): Whether a CSS media query matches.
- [useElementSize](hooks/useElementSize.md): The size of an element, border included.
- [useWindowSize](hooks/useWindowSize.md): The size of the window.
- [useIntersectionObserver](hooks/useIntersectionObserver.md): Whether an element is in view.
- [useClipboard](hooks/useClipboard.md): Copies text.
- [useIdle](hooks/useIdle.md): `true` once the user has done nothing for the given time (one minute by default).
- [useOnlineStatus](hooks/useOnlineStatus.md): Whether the browser believes it is online.
- [usePageVisibility](hooks/usePageVisibility.md): `false` while the tab is hidden, for example to pause work.

## Accessibility

- [useReducedMotion](hooks/useReducedMotion.md): `true` when the user has asked their system for less motion (`prefers-reduced-motion: reduce`).
- [useScrollLock](hooks/useScrollLock.md): Stops the page scrolling while `locked` is `true` (the default), and keeps it from jumping sideways when the scrollbar goes.
- [useRestoreFocus](hooks/useRestoreFocus.md): Returns focus to where it was when `active` turned on, once it turns off or the component unmounts, if that element is still on the page.
- [useFocusTrap](hooks/useFocusTrap.md): Keeps Tab and Shift+Tab inside an element while `active` is `true`.
- [useInert](hooks/useInert.md): Makes everything outside an element unreachable by pointer, keyboard and screen reader while `active` is `true`, using the browser's `inert` attribute.
- [useAnnouncer](hooks/useAnnouncer.md): Tells screen readers that something changed, such as "3 results" or "Saved", without moving focus.
- [useRovingTabIndex](hooks/useRovingTabIndex.md): One Tab stop for a group, with the arrow keys moving between its items: a toolbar, a tab list or a menu.
- [useFocusVisible](hooks/useFocusVisible.md): Whether the browser would show a focus indicator on an element right now, for what CSS `:focus-visible` cannot do, such as showing a hint or drawing your own ring.

## Forms

- [useForm](hooks/useForm.md): Takes the initial values and, if you like, a schema, checks for single fields and an `onSubmit`.
- [useField](hooks/useField.md): One field, reading and re-rendering on its own.
- [useFieldArray](hooks/useFieldArray.md): A list of items, such as payments.
- [useWatch](hooks/useWatch.md): Reads values from a form and renders again when they change.
- [useFormState](hooks/useFormState.md): The form-wide state, for a component that shows it without rendering the form: a submit button, a list of problems, a status line.
- [useValidation](hooks/useValidation.md): Checks one value without a form.
- [useDirtyState](hooks/useDirtyState.md): Whether a value has changed since it was saved.
- [useAutoSave](hooks/useAutoSave.md): Saves a value a moment after it stops changing (`delay`, 1,000 ms by default).
- [useMultiStepForm](hooks/useMultiStepForm.md): The position in a form with steps, with a check before a step is left.

## Async and reducers

- [useAsync](hooks/useAsync.md): Runs an async task on mount and again when the dependencies change.
- [useAsyncReducer](hooks/useAsyncReducer.md): Like `useReducer`, but `dispatch` also accepts an async function that can dispatch more actions and read the latest state.
- [createReducerHook](hooks/createReducerHook.md): Builds a reducer hook from plain functions, with typed actions.

## Context

- [createStrictContext](hooks/createStrictContext.md): A context whose hook throws a clear error when the provider is missing.
- [createSelectableContext](hooks/createSelectableContext.md): A context whose consumers re-render only when the part they select changes.
