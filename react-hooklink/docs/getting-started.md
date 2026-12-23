<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Getting started

## Install

```bash
npm install @koiwu/react-hooklink
```

Import only what you use. Hooklink is ES modules with `"sideEffects": false`, so bundlers drop the rest. Most hooks are under 1 KB gzipped; the largest, useForm, is about 6 KB.

For AI features (questions about data, streamed text for screen readers, tool approval) see `@koiwu/react-hooklink-ai`; `npx -p @koiwu/react-hooklink-ai hooklink-mcp` serves these docs over MCP.

The package ships ES modules only. With React Server Components (such as the Next.js App Router), use these hooks in client components.

### With a coding agent

If a coding agent works in your app, add this line to your app's own `AGENTS.md` (or `CLAUDE.md`), so it reads Hooklink's docs before it uses the packages:

```markdown
This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui`, `@koiwu/react-hooklink-data` or `@koiwu/react-hooklink-ai`, read the `AGENTS.md` in that package (`node_modules/@koiwu/<package>/AGENTS.md`).
```

In the 1.3 evals, Claude Code with this line opened the docs more often and spent 12 to 15% less per task than without the docs. With the bundled docs alone, the saving was within noise. The numbers are in [the 1.3 eval results](https://github.com/wuuster/koiwu/blob/master/evals/history/1.3.md).

## What's inside

| Group | Hooks and helpers |
| --- | --- |
| State | [`useBoolean`](hooks/useBoolean.md#useboolean), [`useObjectState`](hooks/useObjectState.md#useobjectstate), [`useArray`](hooks/useArray.md#usearray), [`useStateRef`](hooks/useStateRef.md#usestateref), [`useResettableState`](hooks/useResettableState.md#useresettablestate), [`usePrevious`](hooks/usePrevious.md#useprevious), [`useGlobalState`](hooks/useGlobalState.md#useglobalstate), [`useDerivedState`](hooks/useDerivedState.md#usederivedstate), [`useStateMachine`](hooks/useStateMachine.md#usestatemachine) |
| Saved state | [`useLocalStorage`](hooks/useLocalStorage.md#uselocalstorage), [`useSessionStorage`](hooks/useSessionStorage.md#usesessionstorage), [`usePersistedState`](hooks/usePersistedState.md#usepersistedstate), [`useCookie`](hooks/useCookie.md#usecookie), [`useURLState`](hooks/useURLState.md#useurlstate) |
| Timing and callbacks | [`useDebounce`](hooks/useDebounce.md#usedebounce), [`useThrottle`](hooks/useThrottle.md#usethrottle), [`useTimeout`](hooks/useTimeout.md#usetimeout), [`useInterval`](hooks/useInterval.md#useinterval), [`useEventCallback`](hooks/useEventCallback.md#useeventcallback) |
| Browser and DOM | [`useElement`](hooks/useElement.md#useelement), [`useElementSize`](hooks/useElementSize.md#useelementsize), [`useWindowSize`](hooks/useWindowSize.md#usewindowsize), [`useEventListener`](hooks/useEventListener.md#useeventlistener), [`useClickOutside`](hooks/useClickOutside.md#useclickoutside), [`useKeyStroke`](hooks/useKeyStroke.md#usekeystroke), [`useScroll`](hooks/useScroll.md#usescroll), [`useIntersectionObserver`](hooks/useIntersectionObserver.md#useintersectionobserver), [`useMediaQuery`](hooks/useMediaQuery.md#usemediaquery), [`useClipboard`](hooks/useClipboard.md#useclipboard), [`useIdle`](hooks/useIdle.md#useidle), [`useOnlineStatus`](hooks/useOnlineStatus.md#useonlinestatus), [`usePageVisibility`](hooks/usePageVisibility.md#usepagevisibility) |
| Accessibility | [`useReducedMotion`](hooks/useReducedMotion.md#usereducedmotion), [`useScrollLock`](hooks/useScrollLock.md#usescrolllock), [`useRestoreFocus`](hooks/useRestoreFocus.md#userestorefocus), [`useFocusTrap`](hooks/useFocusTrap.md#usefocustrap), [`useInert`](hooks/useInert.md#useinert), [`useAnnouncer`](hooks/useAnnouncer.md#useannouncer), [`useRovingTabIndex`](hooks/useRovingTabIndex.md#userovingtabindex), [`useFocusVisible`](hooks/useFocusVisible.md#usefocusvisible) |
| Forms | [`useForm`](hooks/useForm.md#useform), [`useField`](hooks/useField.md#usefield), [`useFieldArray`](hooks/useFieldArray.md#usefieldarray), [`useWatch`](hooks/useWatch.md#usewatch), [`useFormState`](hooks/useFormState.md#useformstate), [`useValidation`](hooks/useValidation.md#usevalidation), [`useDirtyState`](hooks/useDirtyState.md#usedirtystate), [`useAutoSave`](hooks/useAutoSave.md#useautosave), [`useMultiStepForm`](hooks/useMultiStepForm.md#usemultistepform) |
| Async and reducers | [`useAsync`](hooks/useAsync.md#useasync), [`useAsyncReducer`](hooks/useAsyncReducer.md#useasyncreducer), [`createReducerHook`](hooks/createReducerHook.md#createreducerhook) |
| Context | [`createStrictContext`](hooks/createStrictContext.md#createstrictcontext), [`createSelectableContext`](hooks/createSelectableContext.md#createselectablecontext) |

## What hooks return

- **A single value** when there is one thing to read: `useDebounce`, `useMediaQuery`, `useIdle`.
- **An array** when the hook works like `useState` or `useReducer`, value first: `useGlobalState`, `useLocalStorage`, `useElement`.
- **An object** when there are named parts, helpers or a status: `useBoolean`, `useAsync`, `useClipboard`.

Take `ref` out of an object as you call the hook (`const { ref, width } = useElementSize()`). Reading `size.ref` while rendering trips React's `react-hooks/refs` lint rule.
