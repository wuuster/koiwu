# Changelog

Versions follow [semantic versioning](https://semver.org). From 1.0.0, a breaking change comes only with a new major version. Before that, a minor release could include one.

## Unreleased

- Smaller install: no source maps and no changelog in the package, and `docs/spec.json` has one export per line.
- Docs: a new `docs/api.md` has every export and its parameters on a line each, and a shorter `AGENTS.md` points at it, so a coding agent has no need of the built files.
- Fixed: with `validateOn: 'blur'`, a press on a button could lose its click, when the field being left showed a message that moved the button. The check now waits until the pointer is released.

## 1.6.0

- `docs/spec.json`: every export with its import path, signature, summary, example, traps, review notes, server rendering, React Native and sensitive-data marks and size budget, in a format tools can read. Every example is a complete module that type-checks and loads on a server.
- Types such as `HookOptions` and `StorageProvider` can be imported from the single-export paths that use them.
- A stability promise for 1.x, in `STABILITY.md` in the repository.

## 1.5.0

- The README and `AGENTS.md` say what bundlers can drop, and point to `@koiwu/react-hooklink-ai`; keywords for tree shaking.
- Each hook's doc comment carries an `@example`.
- `inspector.enable()` does nothing when `NODE_ENV` is `'production'`, so a call left in by mistake copies no hook values.

## 1.3.0

Docs for coding agents now ship inside the package, so an agent working in your project can use the hooks correctly from `node_modules` alone. No hook changes.

- `AGENTS.md`: a short guide for agents: which package to use for what, imports, which hook fits which job, the rules that prevent wrong results, and how to check the work.
- `docs/`: `index.md` lists every page with one line each. There is a page per hook (`docs/hooks/useDebounce.md` and so on), made from this README so the two always agree, and pages on choosing a hook, recipes, gotchas, forms, accessibility and server rendering. Every code example in them type checks against the package.
- Each hook's doc comment links to its page, so an agent or editor reading the type declarations finds it.
- The docs add about 86 KB to the unpacked package and nothing to your bundle, since nothing imports them.
- The README opens with a line that points agents to `AGENTS.md`, names the form components and data packages, and no longer mentions a form draft on the server (saving drafts was taken out before 1.2.0).
- Install has a new part, "With a coding agent": the one line to add to your app's own `AGENTS.md` so an agent reads these docs first. In the 1.3 evals, that line is what cut Claude Code's cost per task (12 to 15%); the bundled docs alone were within noise.

## 1.2.0

Sixth review round (HL-135): a `flush()` waiting behind a save does not send again once the component has unmounted.

Fifth review round (HL-127, HL-128): `flush()` followed at once by unmount sends once (HL-127). An explicit `flush()` saves even while
`enabled` is off, and nothing else does (HL-128).

Fourth review round (HL-117 to HL-119): `useAutoSave` with `saveOnUnmount` no longer saves when the option is turned off while the component stays (HL-117), and a failure that arrives
after the value changed no longer stops the newer value being saved on unmount (HL-118). `useMultiStepForm`: going back while a step is
being checked stops the checks of the steps after it (HL-119). `useAutoSave` is now 1,035 bytes gzipped, with a written exception.

Third review round (HL-109 to HL-111, and what was found beside them): `useAutoSave` no longer lets a value that failed be resent
by a save that was waiting behind it, does not run a queued save or the save on unmount once `enabled` is off, and does not call
a custom `equal` with nothing (HL-109). `useForm` shows a required-field message for a field the values do not have yet, and a
message set with `setError` while a check was running is kept, for a single field and for the whole form (HL-110). In
`useMultiStepForm`, going back while a check runs ends the check, so a late "yes" cannot move the form forward again (HL-111).
A message set by hand that stands on a checked field
makes that check (and a submit) fail, and `saveOnUnmount` does not resend a value that already failed.

Second review round (HL-97 to HL-102): `useAutoSave` no longer sends a value that failed again by itself (HL-101: a value
queued behind a save, a changed `enabled` or `delay`), and `useForm` no longer shows an asynchronous answer on a field whose
value changed after the check started, nor lets a whole-form check wipe a message that a change made meanwhile (HL-102).

Headless form hooks and four standalone hooks. No existing hook changes.

- `useForm`: form state outside React, so typing in one field renders only the component that reads it. Typed paths, `validateOn` (`blur`, `change` or `submit`), a Standard Schema (Zod, Valibot, ArkType) or checks per field, `onSubmit` that receives the schema output, focus on the first invalid field, and resets.
- `useField`, `useFieldArray`, `useWatch`: one field, a list whose items keep their keys and messages when reordered, and a value or the whole form to read.
- `useValidation`, `useDirtyState`, `useAutoSave`, `useMultiStepForm`: work without a form.
- Paths refuse `__proto__`, `constructor`, `prototype`, empty segments and very long or deep paths. A check that throws or rejects is a failure. Server errors are dropped when their field changed after the submit.
- Errors and values are never sent to the inspector; only counts are.
- Fixed after an independent review: `useAutoSave` no longer loses a change back to the saved value made during a save (HL-80), and a save callback that throws before it returns no longer blocks later saves (HL-83); `useForm` matches server messages to the values that were checked and sent, not to what was typed while an async check ran (HL-84).
- Saving a draft of a form in storage was taken out before this release. It returns later as its own hook, with its privacy rules decided up front.
- `useForm` is larger than the 1,024 byte limit (6,276 bytes gzipped when added), a third documented exception. The other form hooks fit.

## 1.1.0

Eight accessibility hooks. No existing hook changes.

- `useReducedMotion`: whether the user asked for less motion. It is `true` on the server, so a page starts calm.
- `useScrollLock`: stop the page scrolling behind a modal, without a sideways jump. Locks can overlap.
- `useRestoreFocus`: give focus back to where it was when something opened.
- `useFocusTrap`: keep Tab inside an element, with nested traps, radio groups and recovery when the focused element is removed.
- `useInert`: make everything outside an element unreachable, using the `inert` attribute, including what is added later.
- `useAnnouncer`: tell screen readers about a change, politely or assertively, with a `container` option for use inside a modal.
- `useRovingTabIndex`: one Tab stop for a group, with arrow keys, Home and End, and a choice about disabled items. It returns prop getters, a new shape for this library.
- `useFocusVisible`: whether the browser would show a focus indicator on an element.
- `useFocusTrap` and `useRovingTabIndex` are larger than the 1,024 byte limit the other hooks keep to. They are the two documented exceptions: each handles cases that a smaller version gets wrong.
- They add no ARIA of their own, so a custom modal is still yours to label. Prefer a native `<dialog>` where you can.

## 1.0.1

No code changes. The package page and the repository are easier to find and say who made it.

- More keywords, and the live docs site as the package homepage.
- The README links to the live examples and names its author.
- `package.json` and the license name the author, Koiwu Beyan.

## 1.0.0

The API is now stable.

- 15 new hooks: `useClipboard`, `useDerivedState`, `useElementSize`, `useIdle`, `useIntersectionObserver`, `useOnlineStatus`, `usePageVisibility`, `usePersistedState`, `usePrevious`, `useResettableState`, `useSessionStorage`, `useStateMachine`, `useThrottle`, `useURLState` and `useWindowSize`.
- A written rule for what hooks return.
- Experimental groundwork for developer tools: `inspector`, and a `label` option on hooks that hold a value. It hands out copies of what hooks hold. Turn it on only in development.

### Fixed

- `createSelectableContext`: a component no longer shows a value from a transition that has not finished.
- `useGlobalState` and `useLocalStorage`: a new key gets its own initial value, not the previous key's.
- `useGlobalState`: a render that React throws away no longer sets the shared value.
- `useLocalStorage`: after the browser refuses to save, a later save from another tab is picked up.
- `useLocalStorage`: a removal the browser refuses no longer brings the old value back.
- `useCookie`: no longer throws where cookies are blocked, and refuses a name, path, domain or `sameSite` that would add its own attributes.
- `useCookie`: a fraction in `maxAge` is rounded down. Browsers ignored it, so the cookie lasted only for the session.
- `useEventListener`: the `signal` option is no longer ignored.
- `useAsync`: going back to earlier dependencies no longer shows their old data while loading.

### Upgrading from 0.x

No existing hook changes what it takes or returns. The one new refusal: `useCookie` now throws if a cookie name, path, domain or `sameSite` contains `;` or a control character, if the name contains `=`, or if `maxAge` cannot be written as whole seconds, such as `NaN` or `Infinity`.

- `createSelectableContext`: if React pauses a transition that changes the value, it now redoes the update without pausing, so that every component sees the same data. A selector that throws on data from before the change can make React log an error it recovers from.
- Set the dependency to `^1.0.0`. A range such as `^0.2.0` never moves to 1.0.0 by itself.
- TypeScript users need TypeScript 5 or newer.

## 0.2.0

No hook behaves differently.

- Apps that don't use `useCookie`, `useGlobalState` or `useLocalStorage` no longer include leftover code from them.
- Every change is checked on React 18 and 19, with limits on test coverage and size.
- Releases are built on GitHub and go live only after a maintainer approves them on npm.

## 0.1.0

First release: 22 hooks and helpers.
