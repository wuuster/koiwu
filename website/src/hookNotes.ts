import type { HookName } from './catalog';

/** What a page adds to the API reference: when to reach for the hook, what trips people up, and where to look next. */
export interface HookNote {
  /** The release that added it. */
  since: '0.1.0' | '1.0.0' | '1.1.0' | '1.2.0';
  /** One or two sentences: the job it is for, and when something else is the better tool. */
  when: string;
  /** Things worth knowing before using it. */
  notes: string[];
  related: HookName[];
}

// Typed by HookName, so a new hook without notes fails the type check.
export const notes: Record<HookName, HookNote> = {
  useBoolean: {
    since: '0.1.0',
    when: 'Open and closed, on and off, shown and hidden: any two-state value, such as a menu, a dialog or a checkbox.',
    notes: ['The start can be `true`, `false` or a function that returns one.', 'For more than two states, `useStateMachine` keeps impossible moves out.'],
    related: ['useResettableState', 'useStateMachine'],
  },
  useObjectState: {
    since: '0.1.0',
    when: 'A group of related fields that change on their own, such as a filter panel or a settings form that does not need validation.',
    notes: ['Updates merge one level deep. A nested object is replaced, not merged, so spread it yourself.', 'For validation, touched state and submit handling, use `useForm` instead.'],
    related: ['useForm', 'useResettableState'],
  },
  useArray: {
    since: '0.1.0',
    when: 'A list the user adds to and removes from, such as tags or a to-do list.',
    notes: ['`updateAt` and `removeAt` take an index, so keep your own ids if rows can be reordered.', 'For a list of form fields with messages that follow their rows, use `useFieldArray`.'],
    related: ['useFieldArray', 'useObjectState'],
  },
  useStateRef: {
    since: '0.1.0',
    when: 'A handler or timer that must read the value you just set, before React has rendered again.',
    notes: ['`ref.current` is read-only: set the value through `setState`.', 'Reading the ref during render is not what it is for; read the state there.'],
    related: ['useEventCallback', 'usePrevious'],
  },
  useResettableState: {
    since: '0.1.0',
    when: 'A value with a way back to where it started, such as a filter with a "Clear" button.',
    notes: ['`reset` returns to the initial value the hook was first given.', 'For a whole form, `form.reset()` clears values, messages and touched state together.'],
    related: ['useObjectState', 'useDirtyState'],
  },
  usePrevious: {
    since: '0.1.0',
    when: 'Comparing a value with the one before it: a number that went up or down, a tab that changed.',
    notes: ['It is `undefined` until the value has changed once.', 'Pass a primitive or a memoized value, or every render looks like a change.'],
    related: ['useStateRef', 'useDirtyState'],
  },
  useGlobalState: {
    since: '0.1.0',
    when: 'A small value several distant components share, with no provider to set up: a theme, a signed-in name, a cart count.',
    notes: ['The first initial value to reach the screen wins, so give each key one initial value and one type.', 'It lasts until the page reloads. To keep it, use `useLocalStorage`.'],
    related: ['useDerivedState', 'useLocalStorage', 'createSelectableContext'],
  },
  useDerivedState: {
    since: '0.1.0',
    when: 'A component that needs only part of a global value, such as a count of the items in a cart, and should render only when that part changes.',
    notes: ['If the selector builds a new object or array, pass the fourth argument that says when two results are equal.'],
    related: ['useGlobalState', 'createSelectableContext'],
  },
  useStateMachine: {
    since: '0.1.0',
    when: 'A flow with a few named states, such as idle, loading, success and failed, where some moves must be impossible.',
    notes: ['An event the current state does not handle is ignored, which is the point.', 'The definition is read once. Declare it outside the component, with `as const`.'],
    related: ['useBoolean', 'useAsync'],
  },
  useLocalStorage: {
    since: '0.1.0',
    when: 'A choice that should survive a reload and show up in every open tab: a theme, a sidebar width, a dismissed banner.',
    notes: ['Values are saved as JSON, and their shape is not checked when read back.', 'If the browser refuses to save, the change stays in memory until the page closes.', 'Never keep secrets here: any script on the page can read `localStorage`.'],
    related: ['useSessionStorage', 'usePersistedState', 'useCookie'],
  },
  useSessionStorage: {
    since: '1.0.0',
    when: 'The same as `useLocalStorage`, for a value that should be forgotten when the tab closes.',
    notes: ['Reload the tab to resume the same step. A second tab can start with a copy, then changes independently. Use `useLocalStorage` if the tabs should stay in sync.'],
    related: ['useLocalStorage', 'usePersistedState'],
  },
  usePersistedState: {
    since: '1.0.0',
    when: 'Saved state in a place of your choice, such as a test double, an in-memory store or a storage you wrap.',
    notes: ['The storage needs `getItem`, `setItem` and `removeItem`, and must work without waiting.', 'Declare the storage outside the component, or memoize it.'],
    related: ['useLocalStorage', 'useSessionStorage'],
  },
  useURLState: {
    since: '1.0.0',
    when: 'A view the user may want to share or bookmark: a selected tab, a search term, a page number.',
    notes: ['Values are strings, so parse numbers and lists yourself.', 'Pass `{ push: true }` so each change is a history entry and Back undoes it.'],
    related: ['useLocalStorage', 'useDebounce'],
  },
  useCookie: {
    since: '0.1.0',
    when: 'A small value the server also needs to read, such as a language choice.',
    notes: ['`HttpOnly` cookies are invisible to JavaScript, so this is not for sign-in tokens.', 'To remove a cookie, pass the same `path` and `domain` it was set with.', 'It refuses a name, path or domain that would add attributes of its own.'],
    related: ['useLocalStorage', 'useURLState'],
  },
  useDebounce: {
    since: '0.1.0',
    when: 'Waiting for typing to stop before searching or saving.',
    notes: ['Pass a primitive or memoized value: a new object on every render never settles.', 'To limit how often something changes instead of waiting for quiet, use `useThrottle`.'],
    related: ['useThrottle', 'useAsync', 'useAutoSave'],
  },
  useThrottle: {
    since: '1.0.0',
    when: 'A value that changes very fast, such as a scroll position or a slider, where you want updates now and then, not only at the end.',
    notes: ['The latest value arrives even if it falls between two intervals. Throttle a live scroll indicator so it updates during a drag. Debounce a search to wait until typing stops.'],
    related: ['useDebounce', 'useScroll'],
  },
  useTimeout: {
    since: '0.1.0',
    when: 'Doing something once after a delay, such as hiding a message.',
    notes: ['Pass `null` as the delay to cancel.', 'Changing the callback leaves the timer running. To show a second notification for a full delay, reset the timer or mount a new notification with its own key.'],
    related: ['useInterval', 'useDebounce'],
  },
  useInterval: {
    since: '0.1.0',
    when: 'Doing something again and again, such as a clock or polling.',
    notes: ['Pass `null` as the delay to pause.', 'Pause it while the tab is hidden with `usePageVisibility` if the work is not needed there.'],
    related: ['useTimeout', 'usePageVisibility'],
  },
  useEventCallback: {
    since: '0.1.0',
    when: 'A handler you pass to an effect or a child that must keep its identity yet read the latest props and state.',
    notes: ['Call it from event handlers and effects, not during render.'],
    related: ['useStateRef', 'useEventListener'],
  },
  useElement: {
    since: '0.1.0',
    when: 'You need the DOM node itself in state, so a hook or an effect runs when it appears.',
    notes: ['It is a callback ref: pass it as the `ref` of an element.', 'A `null` node means "not there yet", and hooks that take an element wait for it.'],
    related: ['useEventListener', 'useElementSize', 'useClickOutside'],
  },
  useEventListener: {
    since: '0.1.0',
    when: 'Listening to `window`, `document` or an element without writing the add and remove yourself.',
    notes: ['Leave the target out to listen on `window`.', 'The `signal` option of `addEventListener` is supported.'],
    related: ['useKeyStroke', 'useElement'],
  },
  useClickOutside: {
    since: '0.1.0',
    when: 'Closing a menu, popover or dropdown when the user presses elsewhere.',
    notes: ['Include the button that opens it inside the same element, or the opening press closes it again.', 'Content rendered through a portal counts as outside.'],
    related: ['useKeyStroke', 'useFocusTrap'],
  },
  useKeyStroke: {
    since: '0.1.0',
    when: 'Keyboard shortcuts such as `Esc` to close, `/` to search or `mod+s` to save.',
    notes: ['`mod` is Ctrl on Windows and Linux and Cmd on a Mac.', 'Use `ignoreInputs` so typing a letter in a field does not trigger a shortcut.'],
    related: ['useEventListener', 'useClickOutside'],
  },
  useScroll: {
    since: '0.1.0',
    when: 'Showing a "back to top" button, a progress bar or a sticky header that reacts to scrolling.',
    notes: ['It updates at most every 100 ms by default; change that with the second argument.'],
    related: ['useThrottle', 'useIntersectionObserver'],
  },
  useMediaQuery: {
    since: '0.1.0',
    when: 'Reading any CSS media query in JavaScript, such as a dark preference or a narrow screen.',
    notes: ['The second argument is the server fallback. Pick a layout that works before the browser evaluates the query, such as a collapsed navigation menu.', 'For layout, plain CSS media queries are better; use this when the answer changes what you render.'],
    related: ['useReducedMotion', 'useWindowSize'],
  },
  useElementSize: {
    since: '1.0.0',
    when: 'A chart or canvas that must fit the box it sits in.',
    notes: ['The size includes the border.', 'Put the returned `ref` on the element you want to measure.'],
    related: ['useWindowSize', 'useElement'],
  },
  useWindowSize: {
    since: '1.0.0',
    when: 'Choosing between layouts in code, or sizing something to the whole window.',
    notes: ['Use CSS for layout. Read the viewport width here to choose how many items to fetch. For a chart inside a resizable panel, measure the panel with `useElementSize`.'],
    related: ['useElementSize', 'useMediaQuery'],
  },
  useIntersectionObserver: {
    since: '1.0.0',
    when: 'Lazy loading, "load more" at the end of a list, or knowing which section is on screen.',
    notes: ['Set `rootMargin` to start a moment before the element is really visible.'],
    related: ['useScroll', 'useElement'],
  },
  useClipboard: {
    since: '1.0.0',
    when: 'A "Copy" button for a code sample, a link or an invite code.',
    notes: ['Browsers allow this only on secure pages, usually in response to a click.', '`copied` turns back to `false` after two seconds by default; announce it for screen readers with `useAnnouncer`.'],
    related: ['useAnnouncer', 'useTimeout'],
  },
  useIdle: {
    since: '1.0.0',
    when: 'Pause a slideshow or warn someone before a session expires. Enforce session expiry on the server.',
    notes: ['Pass milliseconds. With `useIdle(3000)`, wait three seconds, then move the pointer to see activity resume.'],
    related: ['usePageVisibility', 'useTimeout'],
  },
  useOnlineStatus: {
    since: '1.0.0',
    when: 'Showing an "offline" notice, or holding back requests until the browser is back online.',
    notes: ['The browser can report `true` on Wi-Fi even when your API is unreachable. Keep unsent changes until the server confirms the save.'],
    related: ['usePageVisibility', 'useAsync'],
  },
  usePageVisibility: {
    since: '1.0.0',
    when: 'Pausing animation, polling or video while the tab is hidden.',
    notes: ['Pass `visible ? 5000 : null` as the delay to `useInterval` to pause polling in a hidden tab. Refresh once on return if the data may be stale.'],
    related: ['useInterval', 'useIdle'],
  },
  useReducedMotion: {
    since: '1.1.0',
    when: 'Turning off or shortening animation for people who asked their system for less motion.',
    notes: ['It is `true` on the server, so a page starts calm and a visitor with no preference sees motion begin once it loads.', 'CSS can do the same with `@media (prefers-reduced-motion)`; use the hook when JavaScript runs the motion.'],
    related: ['useMediaQuery', 'useScrollLock'],
  },
  useScrollLock: {
    since: '1.1.0',
    when: 'Stopping the page scrolling behind a modal or a full-screen menu.',
    notes: ['Locks can overlap, and the page unlocks when the last one lets go.', 'It has not been checked on iOS Safari, which handles page scrolling differently, and it does not support vertical writing modes.'],
    related: ['useFocusTrap', 'useInert', 'useRestoreFocus'],
  },
  useRestoreFocus: {
    since: '1.1.0',
    when: 'Putting focus back on the button that opened a dialog, menu or drawer when it closes.',
    notes: ['A press counts first, because Safari does not focus a button when it is clicked, so the hook must already be mounted when the press happens.', 'Pass `returnTo` when neither the pressed nor the focused element is the right place.'],
    related: ['useFocusTrap', 'useInert'],
  },
  useFocusTrap: {
    since: '1.1.0',
    when: 'A custom modal or drawer where Tab must not leave. Prefer a native `<dialog>` when you can: it does this for you.',
    notes: ['Focus moves in when it turns on, unless it is already inside, so an `autoFocus` field stays focused.', 'It adds no ARIA of its own: label the dialog and set `aria-modal` yourself.', 'Content portaled out of the container counts as outside.'],
    related: ['useInert', 'useRestoreFocus', 'useScrollLock'],
  },
  useInert: {
    since: '1.1.0',
    when: 'Making the page behind a modal unreachable by pointer, keyboard and screen reader.',
    notes: ['Only the content beside the modal is touched, never what it sits inside.', 'A pop-up that the modal opens elsewhere on the page needs `data-hooklink-keep`, or the `keep` option.', 'It uses the browser\'s `inert` attribute; in a browser without it, pair it with `useFocusTrap`.'],
    related: ['useFocusTrap', 'useRestoreFocus', 'useAnnouncer'],
  },
  useAnnouncer: {
    since: '1.1.0',
    when: 'Telling screen reader users about a change that moves no focus: "3 results", "Saved", "Item removed".',
    notes: ['Inside a native `<dialog>` or an inert page, pass the dialog as `container` so announcements stay reachable.', 'Messages that arrive close together are all kept, in order; what is spoken is up to the screen reader.', 'Call it from an event handler or effect, not during render.'],
    related: ['useClipboard', 'useInert'],
  },
  useRovingTabIndex: {
    since: '1.1.0',
    when: 'A toolbar, tab list or menu: one Tab stop, with the arrow keys moving between the items.',
    notes: ['Natively `disabled` items are always skipped. `aria-disabled` items stay focusable unless you set `skipDisabled`.', 'In a right-to-left page the horizontal arrows swap.', 'It returns prop getters, a new shape for this library: spread `getContainerProps()` and `getItemProps(index)`.'],
    related: ['useFocusVisible', 'useKeyStroke'],
  },
  useFocusVisible: {
    since: '1.1.0',
    when: 'Showing a hint or drawing your own ring only when the browser would show a focus indicator.',
    notes: ['It reads the browser\'s own answer, so a click on a button gives `false` and a text field gives `true`.', 'When the browser cannot tell, it answers `true`: in doubt, show the ring.'],
    related: ['useRovingTabIndex', 'useRestoreFocus'],
  },
  useForm: {
    since: '1.2.0',
    when: 'A form with validation and a submit, where you keep your own markup. It keeps state outside React, so typing in one field renders only the component that reads it.',
    notes: ['Form values live in memory. Reloading resets them to the initial values. For autosave, pass the fields you want to save and your own save function to `useAutoSave`.', 'Paths and values are typed from your initial values; an invalid path is a compile error.', 'A check that throws or rejects counts as a failure, never as a pass.', 'Nothing about a value or a message is sent to the inspector.', 'For ready-made inputs bound to a form, see the components in `@koiwu/react-hooklink-ui`.'],
    related: ['useField', 'useFieldArray', 'useFormState', 'useMultiStepForm', 'useAutoSave'],
  },
  useField: {
    since: '1.2.0',
    when: 'One input of a large form, in a small component of its own, so the rest of the form does not render when it changes.',
    notes: ['`props` goes on a native input and `errorProps` on the element that shows the message.'],
    related: ['useForm', 'useWatch'],
  },
  useFieldArray: {
    since: '1.2.0',
    when: 'A list of items inside a form, such as payments or addresses, that can be added, removed and reordered.',
    notes: ['Use `item.key` as the React `key`: it stays with the item when the list is reordered.', 'Replacing the whole list gives its items new keys and new messages.'],
    related: ['useForm', 'useArray'],
  },
  useWatch: {
    since: '1.2.0',
    when: 'Showing something that depends on a form value, such as a live preview or a total.',
    notes: ['Give it a path to render again for that field alone; leave the path out to follow every value.'],
    related: ['useForm', 'useField'],
  },
  useFormState: {
    since: '1.2.0',
    when: 'A submit button, a list of problems or a status line that must show form-wide state without rendering the whole form.',
    notes: ['It renders again when a message or the submit state changes, not when a value does.'],
    related: ['useForm', 'useWatch'],
  },
  useValidation: {
    since: '1.2.0',
    when: 'Checking a single value with no form, such as a username that must be free.',
    notes: ['A sync `validate` answers in the same render; `validateAsync` waits for the value to settle and only runs when `validate` found nothing.', '`valid` is never `true` while a check is running.', 'An answer for an older value is never shown for a newer one.'],
    related: ['useForm', 'useDebounce'],
  },
  useDirtyState: {
    since: '1.2.0',
    when: 'Enabling a Save button, or warning before the page closes, while there are unsaved changes.',
    notes: ['Pass the value you actually sent to `markClean`, so anything typed while it saved stays dirty.', 'Call `markClean()` yourself rather than passing it straight to `onClick`, which would hand it the event.'],
    related: ['useAutoSave', 'useForm'],
  },
  useAutoSave: {
    since: '1.2.0',
    when: 'Saving a draft or a setting a moment after the user stops typing, without a Save button.',
    notes: ['Set `enabled: false` to pause automatic saves. An explicit `flush()` still saves, so a manual Save button keeps working.', 'Saves never overlap: a change during a save is sent once, after it, with the latest value.', 'A failed save is not retried by itself; the next change, or `flush()`, tries again.', 'Nothing is saved on the first render, and a save on unmount is opt-in with `saveOnUnmount`.'],
    related: ['useDirtyState', 'useDebounce'],
  },
  useMultiStepForm: {
    since: '1.2.0',
    when: 'A wizard, checkout or onboarding with steps, where each step is checked before the next.',
    notes: ['The values stay in `useForm`, so going back keeps what was typed.', 'Going back while a check runs ends that check, so a late "yes" cannot move you forward again.'],
    related: ['useForm', 'useValidation'],
  },
  FormPathError: {
    since: '1.2.0',
    when: 'Catching the error a form throws for an unsafe path, such as one built from user input.',
    notes: ['A path that is empty, too long or too deep, or that names `__proto__`, `constructor` or `prototype`, throws instead of writing anywhere.'],
    related: ['useForm', 'useField'],
  },
  useAsync: {
    since: '0.1.0',
    when: 'Loading data when a component appears or an input changes, with loading and error states.',
    notes: ['An outdated run is aborted through its `signal` and its result ignored.', 'Dependencies must be primitives or memoized values.', '`data` is cleared when the dependencies change and kept during `reload`.'],
    related: ['useAsyncReducer', 'useDebounce', 'useValidation'],
  },
  useAsyncReducer: {
    since: '0.1.0',
    when: 'State that follows actions, some of them async, such as a cart that saves on the server.',
    notes: ['`dispatch` also takes an async function that can dispatch more actions and read the latest state.', 'The third value is `true` while any async action is running.'],
    related: ['createReducerHook', 'useAsync'],
  },
  createReducerHook: {
    since: '0.1.0',
    when: 'A reducer written as plain functions, with typed actions, instead of a switch statement.',
    notes: ['Call it outside your components.', 'Each function takes the state first; anything after it becomes the action\'s arguments.'],
    related: ['useAsyncReducer', 'useStateMachine'],
  },
  createStrictContext: {
    since: '0.1.0',
    when: 'A context that must always have a provider, so forgetting it fails loudly in development instead of giving `undefined`.',
    notes: ['It returns `[Provider, useValue]`, fully typed.'],
    related: ['createSelectableContext'],
  },
  createSelectableContext: {
    since: '0.1.0',
    when: 'A context with a lot of state, where each consumer should render only when the part it uses changes.',
    notes: ['Give the provider a new value instead of mutating the old one.', 'A consumer still renders when its parent does: wrap it in `memo`, or pass it as `children`.'],
    related: ['createStrictContext', 'useGlobalState'],
  },
};
