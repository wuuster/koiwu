# @koiwu/react-hooklink

Small, typed React hooks and helpers for state, timers, browser APIs, async work and context.

Live examples and API reference: https://wuuster.github.io/hooklink-demo/

- Works with React 18 and 19
- Needs TypeScript 5 or newer, if you use TypeScript
- Written in TypeScript, with types included
- No dependencies besides React
- Safe to render on the server
- Unused hooks are left out of your bundle

## Install

```bash
npm install @koiwu/react-hooklink
```

The package ships ES modules only. With React Server Components (such as the Next.js App Router), use these hooks in client components.

## What's inside

| Group | Hooks and helpers |
| --- | --- |
| State | [`useBoolean`](#useboolean), [`useObjectState`](#useobjectstate), [`useArray`](#usearray), [`useStateRef`](#usestateref), [`useResettableState`](#useresettablestate), [`usePrevious`](#useprevious), [`useGlobalState`](#useglobalstate), [`useDerivedState`](#usederivedstate), [`useStateMachine`](#usestatemachine) |
| Saved state | [`useLocalStorage`](#uselocalstorage), [`useSessionStorage`](#usesessionstorage), [`usePersistedState`](#usepersistedstate), [`useCookie`](#usecookie), [`useURLState`](#useurlstate) |
| Timing and callbacks | [`useDebounce`](#usedebounce), [`useThrottle`](#usethrottle), [`useTimeout`](#usetimeout), [`useInterval`](#useinterval), [`useEventCallback`](#useeventcallback) |
| Browser and DOM | [`useElement`](#useelement), [`useElementSize`](#useelementsize), [`useWindowSize`](#usewindowsize), [`useEventListener`](#useeventlistener), [`useClickOutside`](#useclickoutside), [`useKeyStroke`](#usekeystroke), [`useScroll`](#usescroll), [`useIntersectionObserver`](#useintersectionobserver), [`useMediaQuery`](#usemediaquery), [`useClipboard`](#useclipboard), [`useIdle`](#useidle), [`useOnlineStatus`](#useonlinestatus), [`usePageVisibility`](#usepagevisibility) |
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

`inspector.entries()` lists each one's `hook`, `label` and `value`. It only reports: values are copies, so nothing done to them reaches your app. Getters are never run, and they, functions and page elements appear as short names. The same goes for what an Error, a Map or a Set holds. A value that cannot be copied shows as `[unreadable]`. While it is on, those copies hold whatever your hooks do, cookies and saved data included, so call `enable()` only in development.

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

Everything renders on the server, where browser values get a stand-in: `useMediaQuery` returns its second argument, `useCookie` its second argument, `useOnlineStatus` and `usePageVisibility` their argument (`true` by default), `useScroll`, `useWindowSize` and `useElementSize` zero, `useElement` `null`, and `useIdle` and `useIntersectionObserver` `false`. Saved, shared and URL state start from the initial value. `useAsync` reports `loading`.

## Development

- `npm test`: run the tests
- `npm run test:coverage`: run the tests and check coverage
- `npm run test:browser`: try the built package in Chromium, Firefox and WebKit. Run `npx playwright install chromium firefox webkit` once first
- `npm run typecheck`: check types
- `npm run lint`: check code style and hook rules
- `npm run build`: build into `dist/`
- `npm run size`: after a build, show what each import costs and check the limits

See [RELEASING.md](RELEASING.md) to publish a version, and [CHANGELOG.md](CHANGELOG.md) for what changed.

## Author

Made by [Koiwu Beyan](https://koiwu.com), Senior Front-End / Full-Stack Engineer. Report a bug or ask a question in [GitHub issues](https://github.com/wuuster/koiwu/issues). To get in touch with the developer, see [About the developer](https://wuuster.github.io/hooklink-demo/#about) on the docs site.

## License

[MIT](LICENSE)
