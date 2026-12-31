# @koiwu/react-hooklink

> **Coding agents:** read [AGENTS.md](AGENTS.md) in this package first (`node_modules/@koiwu/react-hooklink/AGENTS.md`). The full docs are beside it in `docs/`, and match the installed version.

Small, typed React hooks and helpers for state, timers, browser APIs, async work and context.

Live examples and API reference: https://hooklink.github.io/

- Works with React 18 and 19
- Needs TypeScript 5 or newer, if you use TypeScript
- Written in TypeScript, with types included
- No dependencies besides React
- Safe to render on the server
- Unused hooks are left out of your bundle

Two packages build on it: [`@koiwu/react-hooklink-ui`](https://www.npmjs.com/package/@koiwu/react-hooklink-ui), accessible form components, a data table and charts, and [`@koiwu/react-hooklink-data`](https://www.npmjs.com/package/@koiwu/react-hooklink-data), an engine that opens CSV and JSON files of 100 MB or more in the browser.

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
| State | [`useBoolean`](#useboolean), [`useObjectState`](#useobjectstate), [`useArray`](#usearray), [`useStateRef`](#usestateref), [`useResettableState`](#useresettablestate), [`usePrevious`](#useprevious), [`useGlobalState`](#useglobalstate), [`useDerivedState`](#usederivedstate), [`useStateMachine`](#usestatemachine) |
| Saved state | [`useLocalStorage`](#uselocalstorage), [`useSessionStorage`](#usesessionstorage), [`usePersistedState`](#usepersistedstate), [`useCookie`](#usecookie), [`useURLState`](#useurlstate) |
| Timing and callbacks | [`useDebounce`](#usedebounce), [`useThrottle`](#usethrottle), [`useTimeout`](#usetimeout), [`useInterval`](#useinterval), [`useEventCallback`](#useeventcallback) |
| Browser and DOM | [`useElement`](#useelement), [`useElementSize`](#useelementsize), [`useWindowSize`](#usewindowsize), [`useEventListener`](#useeventlistener), [`useClickOutside`](#useclickoutside), [`useKeyStroke`](#usekeystroke), [`useScroll`](#usescroll), [`useIntersectionObserver`](#useintersectionobserver), [`useMediaQuery`](#usemediaquery), [`useClipboard`](#useclipboard), [`useIdle`](#useidle), [`useOnlineStatus`](#useonlinestatus), [`usePageVisibility`](#usepagevisibility) |
| Accessibility | [`useReducedMotion`](#usereducedmotion), [`useScrollLock`](#usescrolllock), [`useRestoreFocus`](#userestorefocus), [`useFocusTrap`](#usefocustrap), [`useInert`](#useinert), [`useAnnouncer`](#useannouncer), [`useRovingTabIndex`](#userovingtabindex), [`useFocusVisible`](#usefocusvisible) |
| Forms | [`useForm`](#useform), [`useField`](#usefield), [`useFieldArray`](#usefieldarray), [`useWatch`](#usewatch), [`useFormState`](#useformstate), [`useValidation`](#usevalidation), [`useDirtyState`](#usedirtystate), [`useAutoSave`](#useautosave), [`useMultiStepForm`](#usemultistepform) |
| Async and reducers | [`useAsync`](#useasync), [`useAsyncReducer`](#useasyncreducer), [`createReducerHook`](#createreducerhook) |
| Context | [`createStrictContext`](#createstrictcontext), [`createSelectableContext`](#createselectablecontext) |

## What hooks return

- **A single value** when there is one thing to read: `useDebounce`, `useMediaQuery`, `useIdle`.
- **An array** when the hook works like `useState` or `useReducer`, value first: `useGlobalState`, `useLocalStorage`, `useElement`.
- **An object** when there are named parts, helpers or a status: `useBoolean`, `useAsync`, `useClipboard`.

Take `ref` out of an object as you call the hook (`const { ref, width } = useElementSize()`). Reading `size.ref` while rendering trips React's `react-hooks/refs` lint rule.

## State

### useBoolean

A true/false value. Returns `value`, `setValue`, `setTrue`, `setFalse` and `toggle`.

```tsx
import { useBoolean } from '@koiwu/react-hooklink';

export function Details() {
  const open = useBoolean();

  return (
    <>
      <button onClick={open.toggle}>Details</button>
      {open.value && <p>Here they are.</p>}
    </>
  );
}
```

### useObjectState

State for a plain object. Updates are merged in, one level deep. Returns `[state, update, reset]`.

```tsx
import { useObjectState } from '@koiwu/react-hooklink';

export function Profile() {
  const [user, updateUser, resetUser] = useObjectState({ name: '', age: 0 });

  return (
    <>
      <input value={user.name} onChange={(e) => updateUser({ name: e.target.value })} />
      <button onClick={() => updateUser((u) => ({ age: u.age + 1 }))}>Age: {user.age}</button>
      <button onClick={resetUser}>Reset</button>
    </>
  );
}
```

### useArray

State for a list. Returns `items`, `setItems`, `push`, `updateAt`, `removeAt`, `clear` and `reset`.

```tsx
import { useArray } from '@koiwu/react-hooklink';

export function Todos() {
  const { items, push, removeAt } = useArray<string>();

  return (
    <>
      <button onClick={() => push('New task')}>Add</button>
      <ul>
        {items.map((item, i) => (
          <li key={i} onClick={() => removeAt(i)}>
            {item}
          </li>
        ))}
      </ul>
    </>
  );
}
```

### useStateRef

Like `useState`, plus a read-only ref that has the new value as soon as you set it. Returns `[state, setState, ref]`.

```tsx
import { useStateRef } from '@koiwu/react-hooklink';

export function Counter() {
  const [count, setCount, countRef] = useStateRef(0);

  const add = () => {
    setCount(countRef.current + 1);
    console.log(countRef.current); // already the new number
  };

  return <button onClick={add}>{count}</button>;
}
```

### useResettableState

Like `useState`, plus a way back. Returns `[value, setValue, reset]`.

```tsx
import { useResettableState } from '@koiwu/react-hooklink';


export function Search() {
  const [query, setQuery, reset] = useResettableState('');

  return (
    <>
      <input value={query} onChange={(event) => setQuery(event.target.value)} />
      <button onClick={reset}>Clear</button>
    </>
  );
}
```

### usePrevious

The value from before the latest change, or `undefined` before any change. Pass a primitive or memoized value.

```tsx
import { usePrevious } from '@koiwu/react-hooklink';


export function Price({ amount }: { amount: number }) {
  const before = usePrevious(amount);

  return (
    <p>
      {amount} {before !== undefined && <del>{before}</del>}
    </p>
  );
}
```

### useGlobalState

Like `useState`, shared by every component that uses the same key. The first initial value to reach the screen wins, so give each key one initial value and one type. The value lasts until the page reloads.

```tsx
import { useGlobalState } from '@koiwu/react-hooklink';

function AddButton() {
  const [, setCount] = useGlobalState('cart', 0);
  return <button onClick={() => setCount((n) => n + 1)}>Add to cart</button>;
}

function CartBadge() {
  const [count] = useGlobalState('cart', 0);
  return <span>{count}</span>;
}

export function Shop() {
  return (
    <>
      <AddButton />
      <CartBadge />
    </>
  );
}
```

### useDerivedState

Reads something computed from a `useGlobalState` value and re-renders only when that result changes. Returns `[result, setValue]`, where `setValue` replaces the whole value. If the selector builds a new object or array, pass a fourth argument that says when two results are equal.

```tsx
import { useDerivedState } from '@koiwu/react-hooklink';


// Re-renders when the cart becomes empty or stops being empty, not on every item.
export function CartBadge() {
  const [hasItems] = useDerivedState('cart', [], (items: string[]) => items.length > 0);

  return hasItems ? <span>●</span> : null;
}

// Changes the cart without ever re-rendering for it.
export function AddApple() {
  const [, setCart] = useDerivedState('cart', [] as string[], () => null);

  return <button onClick={() => setCart((items) => [...items, 'apple'])}>Add apple</button>;
}
```

### useStateMachine

State that changes only along the transitions you list. Returns `state`, `send`, `can` and `reset`. An event the current state does not handle is ignored. The definition is read once; if you declare it outside the component, add `as const`.

```tsx
import { useStateMachine } from '@koiwu/react-hooklink';


export function Upload() {
  const upload = useStateMachine({
    initial: 'idle',
    states: {
      idle: { start: 'sending' },
      sending: { finish: 'done', fail: 'idle' },
      done: {},
    },
  });

  return (
    <button disabled={!upload.can('start')} onClick={() => upload.send('start')}>
      {upload.state}
    </button>
  );
}
```

### useLocalStorage

Like `useState`, saved in `localStorage` as JSON and kept in step across components and tabs. Returns `[value, setValue, remove]`. The initial value is used when nothing is saved or the saved text is not valid JSON. The shape of saved data is not checked. If the browser refuses a save or a removal, the change stays in memory until something newer is saved, and is lost when the page closes. A refused removal only hides the value on this page: it is still saved in the browser and comes back after a reload, so do not take a cleared screen as proof that something was deleted.

Values come back as JSON leaves them: a `Date` returns as a string, and a `Map` or `Set` as an empty object.

```tsx
import { useLocalStorage } from '@koiwu/react-hooklink';

export function ThemeToggle() {
  const [theme, setTheme, forgetTheme] = useLocalStorage('theme', 'light');

  return (
    <>
      <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme}</button>
      <button onClick={forgetTheme}>Forget</button>
    </>
  );
}
```

### useSessionStorage

Like `useLocalStorage`, but the value lasts only as long as the browser tab.

```tsx
import { useSessionStorage } from '@koiwu/react-hooklink';


export function Wizard() {
  const [step, setStep] = useSessionStorage('step', 1);

  return <button onClick={() => setStep((current) => current + 1)}>Step {step}</button>;
}
```

### usePersistedState

Like `useLocalStorage`, with a storage of your choice: anything with `getItem`, `setItem` and `removeItem` that works without waiting. Declare it outside the component, or keep it in `useMemo` if it depends on props. A new key or a new storage starts from the initial value passed with it. `window.localStorage` and `window.sessionStorage` passed in are treated as the very ones `useLocalStorage` and `useSessionStorage` use. Keep the provider, and an initial value that is an object, outside the component: written inline, each render makes a new one, so until something is saved the value is a new object on every render.

```tsx
import { usePersistedState, type StorageProvider } from '@koiwu/react-hooklink';


const memory = new Map<string, string>();
const storage: StorageProvider = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => void memory.set(key, value),
  removeItem: (key) => void memory.delete(key),
};

export function Draft() {
  const [draft, setDraft] = usePersistedState('draft', '', { storage });

  return <textarea value={draft} onChange={(event) => setDraft(event.target.value)} />;
}
```

### useURLState

State kept in a query parameter such as `?tab=billing`, so it can be shared as a link. Returns `[value, setValue, remove]`. Values are strings. Pass `{ push: true }` to make each change a history entry. Changes a router makes itself show up on its next render.

```tsx
import { useURLState } from '@koiwu/react-hooklink';


export function Tabs() {
  const [tab, setTab] = useURLState('tab', 'profile');

  return <button onClick={() => setTab('billing')}>{tab}</button>;
}
```

### useCookie

Reads, sets and removes a cookie. Returns `[value, set, remove]`. Options for `set` are `maxAge` (seconds), `path`, `domain`, `sameSite` and `secure`. To remove a cookie, pass the same `path` and `domain` you set it with.

Changes made through the hook update every component using it. `HttpOnly` cookies are invisible to JavaScript, so this is not for auth tokens.

Where cookies are blocked, the value stays `undefined`. Setting or removing throws if the name, path, domain or `sameSite` contains `;` or a control character, or the name contains `=`. Setting also throws on a `maxAge` that cannot be written as whole seconds, such as `NaN` or `Infinity`; a fraction is rounded down.

```tsx
import { useCookie } from '@koiwu/react-hooklink';

export function Language() {
  const [language, setLanguage, removeLanguage] = useCookie('language');

  return (
    <>
      <p>Language: {language ?? 'not set'}</p>
      <button onClick={() => setLanguage('en', { maxAge: 60 * 60 * 24 * 365 })}>English</button>
      <button onClick={() => removeLanguage()}>Clear</button>
    </>
  );
}
```

## Timing and callbacks

### useDebounce

Returns a value once it has stopped changing for the given time. Pass a primitive or memoized value: a new object on every render never settles.

```tsx
import { useState } from 'react';
import { useDebounce } from '@koiwu/react-hooklink';

export function Search() {
  const [text, setText] = useState('');
  const query = useDebounce(text, 300);

  return (
    <>
      <input value={text} onChange={(e) => setText(e.target.value)} />
      <p>Searching for: {query}</p>
    </>
  );
}
```

### useThrottle

Follows a value, but changes at most once per interval. The latest value always arrives. Pass a primitive or memoized value.

```tsx
import { useState } from 'react';
import { useThrottle } from '@koiwu/react-hooklink';


export function Slider() {
  const [value, setValue] = useState(0);
  const slow = useThrottle(value, 200);

  return (
    <>
      <input type="range" value={value} onChange={(event) => setValue(Number(event.target.value))} />
      <p>Sent: {slow}</p>
    </>
  );
}
```

### useTimeout

Runs a function once after a delay. Pass `null` to cancel. A new function does not restart the timer.

```tsx
import { useBoolean, useTimeout } from '@koiwu/react-hooklink';

export function Toast() {
  const open = useBoolean(true);
  useTimeout(open.setFalse, open.value ? 3000 : null);

  return open.value ? <p>Saved!</p> : null;
}
```

### useInterval

Runs a function repeatedly. Pass `null` to pause.

```tsx
import { useState } from 'react';
import { useBoolean, useInterval } from '@koiwu/react-hooklink';

export function Stopwatch() {
  const [seconds, setSeconds] = useState(0);
  const running = useBoolean(true);
  useInterval(() => setSeconds((s) => s + 1), running.value ? 1000 : null);

  return <button onClick={running.toggle}>{seconds}s</button>;
}
```

### useEventCallback

A function that keeps the same identity but always sees the latest values. Call it from event handlers and effects, not during render.

```tsx
import { memo, useState } from 'react';
import { useEventCallback } from '@koiwu/react-hooklink';

const SendButton = memo(function SendButton({ onSend }: { onSend: () => void }) {
  return <button onClick={onSend}>Send</button>;
});

export function Chat() {
  const [text, setText] = useState('');
  // The same function on every render, so SendButton does not re-render as you type.
  const send = useEventCallback(() => alert(text));

  return (
    <>
      <input value={text} onChange={(e) => setText(e.target.value)} />
      <SendButton onSend={send} />
    </>
  );
}
```

## Browser and DOM

### useElement

A callback ref that keeps the DOM node in state, so your component knows when the node appears. Use it wherever another hook asks for an element.

```tsx
import { useEffect } from 'react';
import { useBoolean, useElement } from '@koiwu/react-hooklink';

export function Rename() {
  const editing = useBoolean();
  const [input, inputRef] = useElement<HTMLInputElement>();

  // Runs when the input appears.
  useEffect(() => input?.focus(), [input]);

  return editing.value ? <input ref={inputRef} /> : <button onClick={editing.setTrue}>Rename</button>;
}
```

### useEventListener

Adds an event listener and removes it for you. Leave the target out to listen on `window`, or pass an element from `useElement`. A `null` target means "not there yet". A fourth argument takes the usual `addEventListener` options, `signal` included.

```tsx
import { useState } from 'react';
import { useElement, useEventListener } from '@koiwu/react-hooklink';

export function Status() {
  const [online, setOnline] = useState(true);
  useEventListener('online', () => setOnline(true));
  useEventListener('offline', () => setOnline(false));

  const [box, boxRef] = useElement<HTMLDivElement>();
  useEventListener('dblclick', () => alert('Double-clicked'), box);

  return <div ref={boxRef}>{online ? 'Online' : 'Offline'}</div>;
}
```

### useClickOutside

Calls a function when the user presses outside an element. Put the returned ref on that element, and include the button that opens a menu inside it. Content rendered through a portal counts as outside.

```tsx
import { useBoolean, useClickOutside } from '@koiwu/react-hooklink';

export function Menu() {
  const open = useBoolean();
  const ref = useClickOutside<HTMLDivElement>(open.setFalse);

  return (
    <div ref={ref}>
      <button onClick={open.toggle}>Menu</button>
      {open.value && <p>Settings</p>}
    </div>
  );
}
```

### useKeyStroke

Calls a function when a key or combination is pressed, such as `'esc'`, `'ctrl+k'` or `['mod+s', '?']`. `mod` means Ctrl or Cmd. Options are `target`, `preventDefault` and `ignoreInputs`.

```tsx
import { useBoolean, useKeyStroke } from '@koiwu/react-hooklink';

export function Editor() {
  const help = useBoolean();
  useKeyStroke('mod+s', () => console.log('save'), { preventDefault: true });
  useKeyStroke('?', help.setTrue, { ignoreInputs: true });
  useKeyStroke('esc', help.setFalse);

  return help.value ? <p>Ctrl/Cmd+S saves.</p> : <textarea />;
}
```

### useScroll

The scroll position of the page, or of an element. Updates at most every 100 ms; change that with the second argument.

```tsx
import { useElement, useScroll } from '@koiwu/react-hooklink';

export function ScrollInfo() {
  const page = useScroll();
  const [panel, panelRef] = useElement<HTMLDivElement>();
  const inside = useScroll(panel);

  return (
    <>
      <p>
        Page: {page.y}px. Panel: {inside.y}px.
      </p>
      <div ref={panelRef} style={{ height: 100, overflow: 'auto' }}>
        <div style={{ height: 500 }} />
      </div>
    </>
  );
}
```

### useMediaQuery

Whether a CSS media query matches. The optional second argument is the answer to use during server rendering.

```tsx
import { useMediaQuery } from '@koiwu/react-hooklink';

export function Layout() {
  const wide = useMediaQuery('(min-width: 768px)');
  const dark = useMediaQuery('(prefers-color-scheme: dark)');

  return (
    <p>
      {wide ? 'Wide' : 'Narrow'} screen, {dark ? 'dark' : 'light'} theme
    </p>
  );
}
```

### useElementSize

The size of an element, border included. Returns `ref`, `width` and `height`.

```tsx
import { useElementSize } from '@koiwu/react-hooklink';


export function Panel() {
  const { ref, width, height } = useElementSize<HTMLDivElement>();

  return (
    <div ref={ref}>
      {width} × {height}
    </div>
  );
}
```

### useWindowSize

The size of the window. Returns `width` and `height`.

```tsx
import { useWindowSize } from '@koiwu/react-hooklink';


export function Layout() {
  const { width } = useWindowSize();

  return <p>{width < 600 ? 'Narrow' : 'Wide'}</p>;
}
```

### useIntersectionObserver

Whether an element is in view. Returns `ref`, `isIntersecting` and the latest `entry`. Options are `root`, `rootMargin` and `threshold`.

```tsx
import { useIntersectionObserver } from '@koiwu/react-hooklink';


export function LazyChart() {
  const { ref, isIntersecting } = useIntersectionObserver<HTMLDivElement>({ threshold: 0.5 });

  return <div ref={ref}>{isIntersecting ? 'Chart' : 'Waiting'}</div>;
}
```

### useClipboard

Copies text. Returns `copy`, `copied` (true for two seconds by default) and `error`, which describe the latest copy. Browsers allow this only on secure pages, usually in response to a click.

```tsx
import { useClipboard } from '@koiwu/react-hooklink';


export function CopyLink({ url }: { url: string }) {
  const { copy, copied } = useClipboard();

  return <button onClick={() => copy(url)}>{copied ? 'Copied' : 'Copy link'}</button>;
}
```

### useIdle

`true` once the user has done nothing for the given time (one minute by default).

```tsx
import { useIdle } from '@koiwu/react-hooklink';


export function Status() {
  const away = useIdle(5 * 60_000);

  return <p>{away ? 'Away' : 'Here'}</p>;
}
```

### useOnlineStatus

Whether the browser believes it is online. `true` can still mean the network leads nowhere.

```tsx
import { useOnlineStatus } from '@koiwu/react-hooklink';


export function Offline() {
  return useOnlineStatus() ? null : <p>You are offline.</p>;
}
```

### usePageVisibility

`false` while the tab is hidden, for example to pause work.

```tsx
import { usePageVisibility, useInterval } from '@koiwu/react-hooklink';


export function Refresh({ load }: { load: () => void }) {
  useInterval(load, usePageVisibility() ? 5000 : null);

  return null;
}
```

## Accessibility

Hooks for focus, announcements, motion and keyboard navigation. They add no ARIA of their own: give a dialog its `role` and `aria-modal`, and a toolbar its `role="toolbar"`.

**For a modal, use a native `<dialog>` opened with `showModal()` first.** The browser traps focus, makes the rest of the page inert, closes on Escape and returns focus. These hooks are for what it does not cover: custom menus, popovers and drawers, code that cannot move to `<dialog>` yet, and the pieces around a dialog, such as announcements and arrow-key navigation.

For a custom modal, combine `useFocusTrap` (which also returns focus when the modal closes), `useInert` and `useScrollLock`. Both of the first two give back a ref, so put them on the same element with one small callback. In a browser without `inert`, the trap still keeps Tab inside.

```tsx
import { useCallback } from 'react';
import {
  useBoolean,
  useFocusTrap,
  useInert,
  useKeyStroke,
  useScrollLock,
} from '@koiwu/react-hooklink';

export function Modal() {
  const open = useBoolean();
  useScrollLock(open.value);
  useKeyStroke('esc', open.setFalse);
  const trap = useFocusTrap<HTMLDivElement>(open.value);
  const inert = useInert<HTMLDivElement>(open.value);
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      trap(node);
      inert(node);
    },
    [trap, inert],
  );

  return (
    <>
      <button onClick={open.setTrue}>Delete</button>
      {open.value && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Delete this file?">
          <button onClick={open.setFalse}>Cancel</button>
          <button onClick={open.setFalse}>Delete</button>
        </div>
      )}
    </>
  );
}
```

If one modal can open another, turn the older one's Escape key off while the newer is open, so that Escape closes only the newest: `useKeyStroke('esc', close, { target: covered ? null : undefined })`, where `covered` is `true` while the newer modal is open.

### useReducedMotion

`true` when the user has asked their system for less motion (`prefers-reduced-motion: reduce`). On the server it returns its argument, which is `true` by default: the page starts calm, and a visitor with no preference sees motion begin once it loads.

```tsx
import { useReducedMotion } from '@koiwu/react-hooklink';

export function Welcome() {
  const reduced = useReducedMotion();

  return <h1 className={reduced ? 'title' : 'title slide-in'}>Welcome back</h1>;
}
```

### useScrollLock

Stops the page scrolling while `locked` is `true` (the default), and keeps it from jumping sideways when the scrollbar goes. Scrolling inside the modal still works. Locks can overlap, and the page unlocks when the last one lets go. It does not support vertical writing modes, and has not been checked on iOS Safari, which handles page scrolling differently.

```tsx
import { useBoolean, useScrollLock } from '@koiwu/react-hooklink';

export function Drawer() {
  const open = useBoolean();
  useScrollLock(open.value);

  return (
    <>
      <button onClick={open.setTrue}>Details</button>
      {open.value && (
        <aside aria-label="Details">
          <button onClick={open.setFalse}>Close</button>
        </aside>
      )}
    </>
  );
}
```

### useRestoreFocus

Returns focus to where it was when `active` turned on, once it turns off or the component unmounts, if that element is still on the page. The element is the one the user pressed or that had focus as `active` turned on: a press counts first, because Safari does not focus a button when it is clicked, and that only works if the hook is already mounted when the press happens. Pass `returnTo` when neither is right, such as for a menu opened with a shortcut. `preventScroll` stops the browser scrolling to the element, and `keepMovedFocus` leaves focus alone when the user has already moved it somewhere visible.

```tsx
import { useBoolean, useRestoreFocus } from '@koiwu/react-hooklink';

export function Rename() {
  const open = useBoolean();
  useRestoreFocus(open.value);

  return (
    <>
      <button onClick={open.setTrue}>Rename</button>
      {open.value && (
        <div role="dialog" aria-label="Rename">
          <input aria-label="New name" autoFocus />
          <button onClick={open.setFalse}>Done</button>
        </div>
      )}
    </>
  );
}
```

### useFocusTrap

Keeps Tab and Shift+Tab inside an element while `active` is `true`. Put the returned ref on the container. Focus moves in when it turns on, unless it is already inside (an `autoFocus` field stays focused), and goes back when it turns off. Set `initialFocus` to `'container'` or `false` to start somewhere else, `restoreFocus: false` to leave focus where it ends up, and `returnTo` to name where it goes back to.

It copes with radio groups (only buttons with the same, non-empty `name` are a group), with the focused element being removed or disabled (focus moves to its neighbour), and with traps inside traps: only the newest one acts. Content that a modal opens into another part of the page, such as a select menu, counts as outside unless you mark it `data-hooklink-keep` or name it with `keep`. It does not enter shadow DOM or cross-origin frames, and it treats a positive `tabindex` as `0`. It does not close anything on Escape: use `useKeyStroke`.

```tsx
import { useBoolean, useFocusTrap, useKeyStroke } from '@koiwu/react-hooklink';

export function Invite() {
  const open = useBoolean();
  const ref = useFocusTrap<HTMLDivElement>(open.value);
  useKeyStroke('esc', open.setFalse);

  return (
    <>
      <button onClick={open.setTrue}>Invite</button>
      {open.value && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Invite">
          <input aria-label="Email" />
          <button onClick={open.setFalse}>Send</button>
        </div>
      )}
    </>
  );
}
```

### useInert

Makes everything outside an element unreachable by pointer, keyboard and screen reader while `active` is `true`, using the browser's `inert` attribute. Put the returned ref on the modal. Only the content beside it is touched, never what it sits inside.

Elements added behind the modal while it is open are made inert too. A pop-up that the modal opens into another part of the page, such as a menu, needs `data-hooklink-keep` or the `keep` option (a CSS selector) to stay usable; `observe: false` turns the watching off. Live regions made by `useAnnouncer` are always left alone. In a browser without `inert` this does nothing, so pair it with `useFocusTrap`.

```tsx
import { useBoolean, useInert } from '@koiwu/react-hooklink';

export function Panel() {
  const open = useBoolean();
  const ref = useInert<HTMLDivElement>(open.value);

  return (
    <>
      <button onClick={open.setTrue}>Settings</button>
      {open.value && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Settings">
          <button onClick={open.setFalse}>Close</button>
        </div>
      )}
    </>
  );
}
```

### useAnnouncer

Tells screen readers that something changed, such as "3 results" or "Saved", without moving focus. It returns a function that takes the message and, if it cannot wait, `'assertive'`. Messages that arrive close together are all added to the page, in order, and one sent twice is added twice, so a screen reader is offered each of them. What it speaks, and how, is up to the screen reader and its settings. Call it from an event handler or an ordinary effect. A message sent from a `useLayoutEffect` in a component below the hook is lost when React's `<Activity>` shows hidden content again, because that effect runs before the hook's own.

The hidden regions it speaks through are added to the page when the component mounts, so they exist before the first message. Inside a modal, the rest of the page is out of reach of a screen reader: pass the element as `container` (for a native `<dialog>`, the dialog itself), and give that element child elements, not only text. It does nothing on the server.

```tsx
import { useAnnouncer } from '@koiwu/react-hooklink';

export function Save({ save }: { save: () => Promise<void> }) {
  const announce = useAnnouncer();

  return (
    <button
      onClick={() => {
        save().then(
          () => announce('Saved'),
          () => announce('Could not save', 'assertive'),
        );
      }}
    >
      Save
    </button>
  );
}
```

### useRovingTabIndex

One Tab stop for a group, with the arrow keys moving between its items: a toolbar, a tab list or a menu. Spread `getContainerProps()` on the element around the items and `getItemProps(index)` on each item. It returns those two, and `activeIndex` and `setActiveIndex`.

Options are `orientation` (`'horizontal'` by default, `'vertical'` or `'both'`), `loop` (on), `initialIndex` and `skipDisabled`. Home and End jump to the ends, and in a right-to-left page the horizontal arrows swap. A native `disabled` item, and one that is hidden (with `hidden`, `inert` or CSS such as `display: none`), is always skipped. An item marked `aria-disabled="true"` stays reachable, as a menu needs, unless you set `skipDisabled`, as a toolbar usually wants. The arrow keys are left alone inside text fields, selects and editable elements. The active item is tracked by its index: if it is removed, disabled or hidden, the next usable one takes over, so one item always stays tabbable. Give items the indices you pass to `getItemProps`, and keep them in the order they appear.

```tsx
import { useRovingTabIndex } from '@koiwu/react-hooklink';

export function Toolbar() {
  const { getContainerProps, getItemProps } = useRovingTabIndex<HTMLDivElement>();

  return (
    <div role="toolbar" aria-label="Formatting" {...getContainerProps()}>
      <button {...getItemProps(0)}>Bold</button>
      <button {...getItemProps(1)}>Italic</button>
      <button {...getItemProps(2)} disabled>
        Underline
      </button>
    </div>
  );
}
```

### useFocusVisible

Whether the browser would show a focus indicator on an element right now, for what CSS `:focus-visible` cannot do, such as showing a hint or drawing your own ring. Put the returned `ref` on the element. It reads the browser's own answer when the element gains focus and when a key is pressed, so a click on a button gives `false`, a text field `true`, and a key press while the button has focus `true`. If the browser cannot evaluate `:focus-visible`, it returns `true`. Only the element itself counts, not what is inside it.

```tsx
import { useFocusVisible } from '@koiwu/react-hooklink';

export function Save() {
  const { ref, focusVisible } = useFocusVisible<HTMLButtonElement>();

  return <button ref={ref}>{focusVisible ? 'Save (press Enter)' : 'Save'}</button>;
}
```

These hooks are designed toward WCAG 2.2 AA, and are not certified against it. Their tests run in jsdom on React 18 and 19, and in Chromium, Firefox and WebKit, where each test page is also scanned with axe-core. Automated checks find only some problems, so test your own pages with a keyboard and a screen reader.

## Forms

Hooks for forms with no components attached: you keep your own markup. They keep their state outside React, so typing in one field renders only the component that reads that field, however large the form.

- Fields are addressed by path, such as `'address.city'` or `'payments.0.amount'`. Paths and values are typed from your initial values. A path that is empty, too long or too deep, or that names `__proto__`, `constructor` or `prototype`, throws a `FormPathError` instead of writing anywhere.
- Checks run when a field loses focus, then on every change while it shows a message (`validateOn: 'blur'`, the default). `'change'` checks as people type, and `'submit'` only on submit. When a press on something else takes the focus away, the check waits until the pointer is released, so that the message cannot move the button being clicked and lose the click.
- A schema can be anything that follows [Standard Schema](https://standardschema.dev): Zod, Valibot and ArkType need no adapter. Fields hold the schema's input type, and `onSubmit` receives its output type. A check that throws or rejects counts as a failure, never as a pass.
- Messages are kept for you to show. Nothing is rendered for you, and nothing about a value or a message is sent to the inspector.

### useForm

Takes the initial values and, if you like, a schema, checks for single fields and an `onSubmit`. `form.field(path)` gives the props for an input: `name`, `id`, `value`, `onChange` (it takes an event or a value), `onBlur`, a `ref` (so a failed submit can focus the first invalid field in page order) and, while the field shows a message, `aria-invalid` and `aria-describedby`. Spread `form.errorProps(path)` on the element that shows the message, and `form.formProps` on the `<form>`.

```tsx
import { useForm } from '@koiwu/react-hooklink';

type Signup = { email: string; password: string; agree: boolean };

export function SignupForm() {
  const form = useForm<Signup>({
    initialValues: { email: '', password: '', agree: false },
    fields: {
      email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') },
    },
    onSubmit: async (values, { signal }) => {
      const response = await fetch('/api/signup', { method: 'POST', body: JSON.stringify(values), signal });
      if (!response.ok) return { formError: 'We could not sign you up. Try again.' };
    },
  });

  return (
    <form {...form.formProps}>
      <label>
        Email
        <input type="email" {...form.field('email')} />
      </label>
      <p {...form.errorProps('email')}>{form.errors.email}</p>

      <label>
        Password
        <input type="password" {...form.field('password')} />
      </label>

      <label>
        <input type="checkbox" {...form.field('agree', { type: 'checkbox' })} />I agree
      </label>

      {form.formError && <p role="alert">{form.formError}</p>}
      <button disabled={form.submitting}>Sign up</button>
    </form>
  );
}
```

Details worth knowing:

- **Checking order.** A field's own `validate` runs first, then the schema's issues for that field, then `validateAsync`, and only if the others found nothing. `fields` keys may use `*` for each item of a list: `'payments.*.amount'`.
- **Late answers.** Each field's checks are numbered, and a late answer for an older value is dropped. A message you set by hand with `setError` while a check was running is kept: the check never replaces something newer than itself, whether it checks one field or the whole form, and while it stands the check (and so a submit) does not pass. A required-field message is shown for a field the values do not have yet, too. Submitting checks everything again and ignores earlier checks that are still running.
- **Submitting.** One submit runs at a time. If a field is invalid, `onSubmit` is not called and the first invalid field gets focus. `onSubmit` may return `{ errors, formError }` to show what the server said. A server message appears only on a field that has not changed since the submit; messages for fields that changed are dropped and counted in `form.droppedErrors`, with a message for the form. If `onSubmit` throws, `form.submitError` holds what it threw. `signal` aborts when the form unmounts or is reset.
- **Resetting.** `form.reset()` and `form.reset(values)` clear everything, and `form.resetField(path)` one field. New `initialValues` are ignored unless you pass `reinitialize: true`, which takes them in without overwriting fields that were edited.

### useField

One field, reading and re-rendering on its own. Use it in a small component for each input of a large form, so that the form component does not render when a field changes. `props` goes on a native input, `errorProps` on the element that shows the message.

```tsx
import { useField, type Form } from '@koiwu/react-hooklink';

type Profile = { name: string; city: string };

export function TextInput({ form, name, label }: { form: Form<Profile>; name: 'name' | 'city'; label: string }) {
  const field = useField(form, name);

  return (
    <label>
      {label}
      <input {...field.props} />
      <span {...field.errorProps}>{field.error}</span>
    </label>
  );
}
```

It also returns `value`, `touched`, `dirty`, `setValue` and `blur`.

### useFieldArray

A list of items, such as payments. Each item has a `key` that stays with it when the list is reordered, so use that as the React `key`. Messages follow their items: remove the first payment and the message for the second stays with the second.

```tsx
import { useFieldArray, useForm } from '@koiwu/react-hooklink';

type Invoice = { payments: { amount: string }[] };

export function Payments() {
  const form = useForm<Invoice>({ initialValues: { payments: [{ amount: '' }] } });
  const payments = useFieldArray(form, 'payments');

  return (
    <form {...form.formProps}>
      {payments.items.map((item) => (
        <div key={item.key}>
          <input aria-label={`Payment ${item.index + 1}`} {...form.field(`payments.${item.index}.amount`)} />
          <button type="button" onClick={() => payments.remove(item.index)}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" onClick={() => payments.append({ amount: '' })}>
        Add a payment
      </button>
    </form>
  );
}
```

It also has `prepend`, `insert`, `move`, `swap` and `replace`. Replacing a list gives its items new keys and new messages.

### useWatch

Reads values from a form and renders again when they change. Give it a path to watch one field, and it renders again for that field alone.

```tsx
import { useForm, useWatch } from '@koiwu/react-hooklink';

export function Greeting() {
  const form = useForm({ initialValues: { name: '' } });
  const name = useWatch(form, 'name');

  return (
    <>
      <input aria-label="Name" {...form.field('name')} />
      <p>{name ? `Hello, ${name}` : 'Type your name'}</p>
    </>
  );
}
```

### useFormState

The form-wide state, for a component that shows it without rendering the form: a submit button, a list of problems, a status line. It returns `errors`, `submitting`, `submitCount`, `formError`, `droppedErrors` and `submitError`, and renders again when a message or the submit state changes, not when a value changes.

```tsx
import { useFormState, type Form } from '@koiwu/react-hooklink';

export function SubmitStatus({ form }: { form: Form<{ email: string }> }) {
  const { submitting, errors } = useFormState(form);
  const count = Object.keys(errors).length;

  return <p aria-live="polite">{submitting ? 'Sending…' : count > 0 ? `${count} problems to fix` : ''}</p>;
}
```

`form.fieldId(path)` gives the `id` of a field's input, for a label's `htmlFor` or a link to the field.

### useValidation

Checks one value without a form. A sync `validate` is answered in the same render. `validateAsync` runs after the value stops changing for `debounce` milliseconds (300 by default), only when `validate` found nothing, and gets an `AbortSignal` that fires when the value changes again. An answer for an older value is never shown for a newer one.

```tsx
import { useState } from 'react';
import { useValidation } from '@koiwu/react-hooklink';

async function isTaken(name: string, signal: AbortSignal) {
  const response = await fetch(`/api/names/${encodeURIComponent(name)}`, { signal });
  return response.ok;
}

export function Username() {
  const [name, setName] = useState('');
  const { error, validating } = useValidation(name, {
    validate: (value) => (value.length < 3 ? 'Use at least 3 characters' : undefined),
    validateAsync: async (value, signal) => ((await isTaken(value, signal)) ? 'That name is taken' : undefined),
  });

  return (
    <label>
      Username
      <input value={name} onChange={(event) => setName(event.target.value)} aria-invalid={error ? true : undefined} />
      <span aria-live="polite">{validating ? 'Checking…' : error}</span>
    </label>
  );
}
```

It returns `{ error, validating, valid, failed }`. `valid` is never `true` while a check is running or when `enabled` is `false`.

### useDirtyState

Whether a value has changed since it was saved. It compares by content for plain objects, lists and dates (or use `isEqual`). `warnOnLeave: true` asks the browser to confirm before the page is closed, only while there are unsaved changes.

Pass the value you actually sent to `markClean`. Anything typed while the save was running then stays dirty.

```tsx
import { useState } from 'react';
import { useDirtyState } from '@koiwu/react-hooklink';

export function Notes() {
  const [text, setText] = useState('');
  const { dirty, markClean } = useDirtyState(text, { warnOnLeave: true });

  async function save() {
    const sent = text;
    await fetch('/api/notes', { method: 'PUT', body: sent });
    markClean(sent);
  }

  return (
    <>
      <textarea aria-label="Notes" value={text} onChange={(event) => setText(event.target.value)} />
      <button onClick={() => void save()} disabled={!dirty}>
        Save
      </button>
    </>
  );
}
```

Call `markClean()` yourself rather than passing it straight to `onClick`, which would hand it the event.

### useAutoSave

Saves a value a moment after it stops changing (`delay`, 1,000 ms by default). Saves never overlap: a change during a save is sent once, after it, with the latest value. A failed save is not retried: the value that failed is sent again only when it changes (the next change tries again) or when you call `flush()`, never by turning `enabled` off and on, a new `delay` or a render. Turning `enabled` off stops everything, a save that was waiting behind the one in flight included, and the save on unmount. Only an explicit `flush()` still saves while it is off: you asked for it. It does not save on the first render. When the component unmounts, a save in flight is aborted and nothing more is sent, unless you ask for `saveOnUnmount: true`, whose last save is never aborted (which does not send a value again that already failed, and reads the option as it is when the component goes: turning it off earlier saves nothing).

```tsx
import { useState } from 'react';
import { useAutoSave } from '@koiwu/react-hooklink';

export function Draft() {
  const [text, setText] = useState('');
  const { status, flush } = useAutoSave(text, async (value, signal) => {
    await fetch('/api/draft', { method: 'PUT', body: value, signal });
  });

  return (
    <>
      <textarea aria-label="Draft" value={text} onChange={(event) => setText(event.target.value)} />
      <p aria-live="polite">{status === 'saving' ? 'Saving…' : status === 'error' ? 'Not saved' : status === 'saved' ? 'Saved' : ''}</p>
      <button onClick={() => void flush()}>Save now</button>
    </>
  );
}
```

`status` is `'idle'`, `'waiting'`, `'saving'`, `'saved'` or `'error'`. It also returns `error` and `savedAt`.

### useMultiStepForm

The position in a form with steps, with a check before a step is left. `next()` runs `validateStep` and moves on only if it says yes; a check that throws counts as no. `goTo` backwards is immediate, and forwards it checks every step on the way, in order, and stops at the first that says no. Going back (or `goTo` an earlier step) while a check is running ends that check: its answer is ignored, so a late "yes" cannot move you forward again, and a new `next()` is not held up by it.

```tsx
import { useForm, useMultiStepForm } from '@koiwu/react-hooklink';

const steps = ['account', 'payment', 'review'] as const;
const fieldsOf = { account: ['email'], payment: ['card'], review: [] } as const;

export function Checkout() {
  const form = useForm({ initialValues: { email: '', card: '' } });
  const wizard = useMultiStepForm(steps, {
    validateStep: (step) => form.validate([...fieldsOf[step]]),
  });

  return (
    <form {...form.formProps}>
      <p>
        Step {wizard.index + 1} of {wizard.count}
      </p>
      {wizard.step === 'account' && <input aria-label="Email" {...form.field('email')} />}
      {wizard.step === 'payment' && <input aria-label="Card" {...form.field('card')} />}
      <button type="button" onClick={wizard.back} disabled={wizard.isFirst}>
        Back
      </button>
      {wizard.isLast ? (
        <button>Place order</button>
      ) : (
        <button type="button" onClick={() => void wizard.next()} disabled={wizard.checking}>
          Next
        </button>
      )}
    </form>
  );
}
```

The form's values stay in `useForm`, so going back keeps what was typed. `completed` lists the steps that passed.

## Async and reducers

### useAsync

Runs an async task on mount and again when the dependencies change. An outdated run is aborted through its `signal` and its result ignored. Returns `data`, `error`, `loading` and `reload`.

`data` is cleared when the dependencies change and kept during `reload`. Dependencies must be primitives or memoized values.

```tsx
import { useAsync } from '@koiwu/react-hooklink';

async function loadUser(id: string, signal: AbortSignal) {
  const response = await fetch(`/api/users/${id}`, { signal });
  if (!response.ok) throw new Error(response.statusText);
  return (await response.json()) as { name: string };
}

export function User({ id }: { id: string }) {
  const { data, error, loading, reload } = useAsync((signal) => loadUser(id, signal), [id]);

  if (loading) return <p>Loading…</p>;
  if (error) return <button onClick={reload}>Try again</button>;
  return <p>{data?.name}</p>;
}
```

To have the hooks lint rule check the dependencies of `useAsync`, add it to your ESLint config:

```js
rules: {
  'react-hooks/exhaustive-deps': ['warn', { additionalHooks: '(useAsync)' }],
}
```

### useAsyncReducer

Like `useReducer`, but `dispatch` also accepts an async function that can dispatch more actions and read the latest state. The third value is `true` while any async action is running.

```tsx
import { useAsyncReducer } from '@koiwu/react-hooklink';

type State = { name: string };
type Action = { type: 'loaded'; name: string };

const reducer = (state: State, action: Action): State => ({ ...state, name: action.name });

export function Account() {
  const [state, dispatch, pending] = useAsyncReducer(reducer, { name: '' });

  const load = () =>
    dispatch(async (dispatch) => {
      const response = await fetch('/api/me');
      const { name } = (await response.json()) as State;
      dispatch({ type: 'loaded', name });
    });

  return (
    <button onClick={load} disabled={pending}>
      {state.name || 'Load'}
    </button>
  );
}
```

### createReducerHook

Builds a reducer hook from plain functions, with typed actions. Each function takes the state first; anything after it becomes the action's arguments. Call it outside your components.

```tsx
import { createReducerHook } from '@koiwu/react-hooklink';

const useCounter = createReducerHook(0, {
  add: (count, amount: number) => count + amount,
  reset: () => 0,
});

export function Counter() {
  const [count, actions] = useCounter();

  return (
    <>
      <button onClick={() => actions.add(5)}>{count}</button>
      <button onClick={actions.reset}>Reset</button>
    </>
  );
}
```

## Context

### createStrictContext

A context whose hook throws a clear error when the provider is missing. Returns `[Provider, useValue]`.

```tsx
import { createStrictContext } from '@koiwu/react-hooklink';

const [ThemeProvider, useTheme] = createStrictContext<'light' | 'dark'>('Theme');

function Label() {
  return <p>Theme: {useTheme()}</p>;
}

export function App() {
  return (
    <ThemeProvider value="dark">
      <Label />
    </ThemeProvider>
  );
}
```

### createSelectableContext

A context whose consumers re-render only when the part they select changes. Give the provider a new value instead of mutating the old one. If your selector builds a new object or array, pass a second function that says when two results are equal.

A consumer still re-renders when its parent does, so wrap it in `memo` or pass it to the provider as `children`.

React can pause a transition partway. If the value is changing, it then redoes the whole update without pausing, so that every component sees the same data, as happens with Redux and Zustand. So:

- A value built while rendering, such as `value={{ user, count }}`, is new every time. Build it with `useMemo`, so that transitions which do not change it can still pause.
- Write selectors that cope with data that is not there yet, such as `state.people[id]?.name`. One that throws here can make React log an error and recover by putting the waiting update on screen at once, loading fallbacks included.

```tsx
import { memo, useState } from 'react';
import { createSelectableContext } from '@koiwu/react-hooklink';

interface State {
  user: string;
  count: number;
}

const [StoreProvider, useStore] = createSelectableContext<State>('Store');

// Re-renders when `user` changes, not when `count` does.
const UserName = memo(function UserName() {
  return <p>{useStore((state) => state.user)}</p>;
});

export function App() {
  const [state, setState] = useState<State>({ user: 'Koi', count: 0 });

  return (
    <StoreProvider value={state}>
      <button onClick={() => setState({ ...state, count: state.count + 1 })}>{state.count}</button>
      <UserName />
    </StoreProvider>
  );
}
```

## Developer tools (experimental)

Hooks that hold a value can report it, as groundwork for Hooklink DevTools. Nothing is collected until something calls `inspector.enable()`.

`inspector.entries()` lists each one's `hook`, `label` and `value`. It only reports: values are copies, so nothing done to them reaches your app. Getters are never run, and they, functions and page elements appear as short names. The same goes for what an Error, a Map or a Set holds. A value that cannot be copied shows as `[unreadable]`. While it is on, those copies hold whatever your hooks do, cookies and saved data included, so call `enable()` only in development. In a production build (`NODE_ENV` is `'production'`) it does nothing.

Saved and shared state is named by its key, and context by its name. Name other values with a `label`:

```tsx
import { useBoolean } from '@koiwu/react-hooklink';

export function Menu() {
  const open = useBoolean(false, { label: 'menu open' });

  return <button onClick={open.toggle}>{open.value ? 'Close' : 'Menu'}</button>;
}
```

`label` works on `useBoolean`, `useObjectState`, `useArray`, `useStateRef`, `useResettableState`, `useStateMachine`, `useAsync` (third argument), `useAsyncReducer` and hooks made with `createReducerHook`. `inspector` and `InspectEntry` may change in any release.

## Server rendering

Everything renders on the server, where browser values get a stand-in: `useMediaQuery` returns its second argument, `useCookie` its second argument, `useOnlineStatus` and `usePageVisibility` their argument (`true` by default), `useScroll`, `useWindowSize` and `useElementSize` zero, `useElement` `null`, and `useIdle` and `useIntersectionObserver` `false`. Saved, shared and URL state start from the initial value. `useAsync` reports `loading`. `useReducedMotion` returns its argument (`true` by default), `useFocusVisible` returns `false`, and `useRovingTabIndex` starts from `initialIndex`. The other accessibility hooks only act once the page has loaded, and `useAnnouncer`'s function does nothing on the server. Forms render their initial values on the server.

## Development

- `npm test`: run the tests
- `npm run test:coverage`: run the tests and check coverage
- `npm run test:browser`: try the built package in Chromium, Firefox and WebKit. Run `npx playwright install chromium firefox webkit` once first
- `npm run typecheck`: check types
- `npm run lint`: check code style and hook rules
- `npm run build`: build into `dist/`
- `npm run size`: after a build, show what each import costs and check the limits

See [RELEASING.md](RELEASING.md) to publish a version, and [the changelog](https://github.com/wuuster/koiwu/blob/master/react-hooklink/CHANGELOG.md) for what changed.

## Author

Made by [Koiwu Beyan](https://koiwu.com), Senior Front-End / Full-Stack Engineer. Report a bug or ask a question in [GitHub issues](https://github.com/wuuster/koiwu/issues). To get in touch with the developer, see [About the developer](https://hooklink.github.io/#about) on the docs site.

## License

[MIT](LICENSE)
