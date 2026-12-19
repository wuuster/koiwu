# Changelog

Versions follow [semantic versioning](https://semver.org). From 1.0.0, a breaking change comes only with a new major version. Before that, a minor release could include one.

## 1.2.0

Sixth review round (HL-131 to HL-135): the rule that a row keeps its own left-out fields only when the rest of it is what the form holds
also applies to a row listed on its own (`include: ['users.0']`) and to anything inside a list (HL-131). The privacy filter looks inside
every object JSON writes as one, objects made by a class included (HL-132). Listing more fields for the same draft keeps what was typed:
it neither restores the stored draft over it nor drops the save that was waiting (HL-133). Only the submit that started a send clears the
draft it started under: one that joined a send going, or began with no draft, clears none (HL-134). A `flush()` waiting behind a save does
not send again once the component has unmounted (HL-135).

Fifth review round (HL-123 to HL-128): the draft's privacy filter also looks inside objects made without a prototype (HL-123), and
a restored list gives a row its own left-out fields only when the rest of that row is what the form holds, so a reordered list never gives
a row another row's password (HL-124). A new draft `delay` no longer restores the stored draft over newer text (HL-125), and a submit that
began under one draft key clears that key's draft, not the key in use when it ends (HL-126). `flush()` followed at once by unmount
sends once (HL-127). An explicit `flush()` saves even while `enabled` is off, and nothing else does (HL-128).

Fourth review round (HL-114 to HL-119): a form draft no longer keeps or restores a password, token or similar field that sits inside
a listed parent (`include: ['profile']`), at any depth (HL-114). A draft write still waiting is cancelled when a submit clears the draft (HL-115),
and a second `submit()` that joins one already going no longer clears a draft of what was typed after the first (HL-116). `useAutoSave`
with `saveOnUnmount` no longer saves when the option is turned off while the component stays (HL-117), and a failure that arrives
after the value changed no longer stops the newer value being saved on unmount (HL-118). `useMultiStepForm`: going back while a step is
being checked stops the checks of the steps after it (HL-119). `useAutoSave` is now 1,035 bytes gzipped, with a written exception.

Third review round (HL-109 to HL-111, and what was found beside them): `useAutoSave` no longer lets a value that failed be resent
by a save that was waiting behind it, does not run a queued save or the save on unmount once `enabled` is off, and does not call
a custom `equal` with nothing (HL-109). `useForm` shows a required-field message for a field the values do not have yet, and a
message set with `setError` while a check was running is kept, for a single field and for the whole form (HL-110). In
`useMultiStepForm`, going back while a check runs ends the check, so a late "yes" cannot move the form forward again (HL-111).
A `useForm` draft keeps what was typed while the form was being sent. A message set by hand that stands on a checked field
makes that check (and a submit) fail, and `saveOnUnmount` does not resend a value that already failed.

Second review round (HL-97 to HL-102): `useAutoSave` no longer sends a value that failed again by itself (HL-101: a value
queued behind a save, a changed `enabled` or `delay`), and `useForm` no longer shows an asynchronous answer on a field whose
value changed after the check started, nor lets a whole-form check wipe a message that a change made meanwhile (HL-102).

Headless form hooks and four standalone hooks. No existing hook changes.

- `useForm`: form state outside React, so typing in one field renders only the component that reads it. Typed paths, `validateOn` (`blur`, `change` or `submit`), a Standard Schema (Zod, Valibot, ArkType) or checks per field, `onSubmit` that receives the schema output, focus on the first invalid field, resets, and opt-in drafts.
- `useField`, `useFieldArray`, `useWatch`: one field, a list whose items keep their keys and messages when reordered, and a value or the whole form to read.
- `useValidation`, `useDirtyState`, `useAutoSave`, `useMultiStepForm`: work without a form.
- Paths refuse `__proto__`, `constructor`, `prototype`, empty segments and very long or deep paths. A check that throws or rejects is a failure. Server errors are dropped when their field changed after the submit. A draft never keeps a password input.
- Errors, values and drafts are never sent to the inspector; only counts are.
- Fixed after an independent review: `useAutoSave` no longer loses a change back to the saved value made during a save (HL-80), and a save callback that throws before it returns no longer blocks later saves (HL-83); `useForm` matches server messages to the values that were checked and sent, not to what was typed while an async check ran (HL-84).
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
