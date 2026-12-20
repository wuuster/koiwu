# Choosing a hook

Find the job you have, then read the hook's page in `hooks/`. When two hooks fit, the first is the usual choice.

## State

| You want | Use | Not |
|---|---|---|
| A true/false flag with `toggle`, `setTrue`, `setFalse` | [`useBoolean`](hooks/useBoolean.md) | `useState(false)` plus three handlers |
| An object updated one key at a time | [`useObjectState`](hooks/useObjectState.md) | spreading by hand |
| A list with `push`, `removeAt`, `updateAt` | [`useArray`](hooks/useArray.md) | |
| The value from the previous render | [`usePrevious`](hooks/usePrevious.md) | a ref updated in an effect |
| A value you can reset to its start | [`useResettableState`](hooks/useResettableState.md) | |
| State that only moves along listed transitions | [`useStateMachine`](hooks/useStateMachine.md) | a string plus `if`s |
| State shared by components, with no provider | [`useGlobalState`](hooks/useGlobalState.md), [`useDerivedState`](hooks/useDerivedState.md) to read a part | a module-level variable |
| Context that throws when its provider is missing | [`createStrictContext`](hooks/createStrictContext.md) | `createContext(undefined!)` |
| Context whose consumers re-render only for their part | [`createSelectableContext`](hooks/createSelectableContext.md) | |
| A reducer, also with async actions | [`createReducerHook`](hooks/createReducerHook.md), [`useAsyncReducer`](hooks/useAsyncReducer.md) | |

## Saved state

| You want | Use |
|---|---|
| A value in `localStorage`, kept in step across components and tabs | [`useLocalStorage`](hooks/useLocalStorage.md) |
| The same for the tab only | [`useSessionStorage`](hooks/useSessionStorage.md) |
| Your own storage (memory, a wrapper) | [`usePersistedState`](hooks/usePersistedState.md) |
| A cookie | [`useCookie`](hooks/useCookie.md) |
| A query parameter (`?q=...`), so the state can be shared as a link | [`useURLState`](hooks/useURLState.md) |

## Time

| You want | Use |
|---|---|
| A value once it stops changing (search as you type) | [`useDebounce`](hooks/useDebounce.md) |
| A value at most once per interval (a slider, scrolling) | [`useThrottle`](hooks/useThrottle.md) |
| Run once after a delay, cancel with `null` | [`useTimeout`](hooks/useTimeout.md) |
| Run every so often, pause with `null` | [`useInterval`](hooks/useInterval.md) |
| A stable function that sees the latest props | [`useEventCallback`](hooks/useEventCallback.md) |
| Whether the person has been idle | [`useIdle`](hooks/useIdle.md) |
| Whether the tab is visible, to pause work | [`usePageVisibility`](hooks/usePageVisibility.md) |

## The browser and the DOM

| You want | Use |
|---|---|
| A DOM node in state, for another hook | [`useElement`](hooks/useElement.md) |
| An event listener that is removed for you | [`useEventListener`](hooks/useEventListener.md) |
| Close something on a press outside it | [`useClickOutside`](hooks/useClickOutside.md) |
| Keyboard shortcuts (`'esc'`, `'mod+k'`) | [`useKeyStroke`](hooks/useKeyStroke.md) |
| A media query, the colour scheme | [`useMediaQuery`](hooks/useMediaQuery.md) |
| The window's or an element's size | [`useWindowSize`](hooks/useWindowSize.md), [`useElementSize`](hooks/useElementSize.md) |
| Scroll position | [`useScroll`](hooks/useScroll.md) |
| Whether an element is in view | [`useIntersectionObserver`](hooks/useIntersectionObserver.md) |
| Copy text, with a "Copied" state | [`useClipboard`](hooks/useClipboard.md) |
| Whether the browser is online | [`useOnlineStatus`](hooks/useOnlineStatus.md) |

## Accessibility

Read [Accessibility hooks](accessibility.md) first: a native `<dialog>` comes before any of these.

| You want | Use |
|---|---|
| Tab stays inside a custom modal, focus goes back when it closes | [`useFocusTrap`](hooks/useFocusTrap.md) |
| The rest of the page unreachable while a modal is open | [`useInert`](hooks/useInert.md) |
| The page behind a modal or drawer does not scroll | [`useScrollLock`](hooks/useScrollLock.md) |
| Focus back where it was after something closes | [`useRestoreFocus`](hooks/useRestoreFocus.md) (`useFocusTrap` already does this) |
| Tell screen readers "3 results" or "Saved" | [`useAnnouncer`](hooks/useAnnouncer.md) |
| One Tab stop with arrow keys (toolbar, tabs, menu) | [`useRovingTabIndex`](hooks/useRovingTabIndex.md) |
| Whether the person asked for less motion | [`useReducedMotion`](hooks/useReducedMotion.md) |
| Whether a focus ring would show | [`useFocusVisible`](hooks/useFocusVisible.md) |

## Forms

Read [Form hooks](forms.md) first. For ready-made inputs, see `@koiwu/react-hooklink-ui`.

| You want | Use |
|---|---|
| A form: values, typed paths, validation, submit, server errors | [`useForm`](hooks/useForm.md) |
| One field in its own component, for large forms | [`useField`](hooks/useField.md) |
| A list of items (lines, payments) | [`useFieldArray`](hooks/useFieldArray.md) |
| Read a value to show elsewhere | [`useWatch`](hooks/useWatch.md) |
| Submitting state and messages for a button or summary | [`useFormState`](hooks/useFormState.md) |
| Check one value, with an async check that waits for typing | [`useValidation`](hooks/useValidation.md) |
| Whether something changed since it was saved | [`useDirtyState`](hooks/useDirtyState.md) |
| Save a moment after changes stop | [`useAutoSave`](hooks/useAutoSave.md) |
| Steps, with a check before each step is left | [`useMultiStepForm`](hooks/useMultiStepForm.md) |

## Async

| You want | Use |
|---|---|
| Load data when an id changes, cancel the old request | [`useAsync`](hooks/useAsync.md) |
