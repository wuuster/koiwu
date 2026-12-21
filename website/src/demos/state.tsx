import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  useArray,
  useBoolean,
  useCookie,
  useDerivedState,
  useGlobalState,
  useLocalStorage,
  useObjectState,
  usePrevious,
  useResettableState,
  useStateMachine,
  useStateRef,
} from '@koiwu/react-hooklink';
import { Card } from '../Card';

// #region useBoolean
function BooleanDemo() {
  const active = useBoolean(true);

  return (
    <Card name="useBoolean" hint="Toggle a value between true and false.">
      <button className="switch" role="switch" aria-label="Toggle value"
        aria-checked={active.value} onClick={active.toggle}>
        <span>{active.value ? 'ON' : 'OFF'}</span>
      </button>
      <output>value <span>=</span> <b>{String(active.value)}</b></output>
    </Card>
  );
}
// #endregion

// #region useObjectState
function ObjectStateDemo() {
  const [user, updateUser, resetUser] = useObjectState({ name: 'Koi', age: 30 });

  return (
    <Card name="useObjectState" hint="Change one field without spreading the rest.">
      <input
        aria-label="name"
        placeholder="Name"
        value={user.name}
        onChange={(e) => updateUser({ name: e.target.value })}
      />
      <button onClick={() => updateUser((u) => ({ age: u.age + 1 }))}>Birthday</button>
      <button onClick={resetUser}>Reset</button>
      <p>{JSON.stringify(user)}</p>
    </Card>
  );
}
// #endregion

// #region useArray
function ArrayDemo() {
  const list = useArray(['apples', 'bread']);
  const [text, setText] = useState('');

  return (
    <Card name="useArray" hint="Add, change and remove list items.">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text) return;
          list.push(text);
          setText('');
        }}
      >
        <input
          aria-label="new item"
          placeholder="New item"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button>Add</button>
      </form>
      <ul>
        {list.items.map((item, i) => (
          <li key={i}>
            {item}{' '}
            <button onClick={() => list.updateAt(i, item.toUpperCase())}>Shout</button>
            <button onClick={() => list.removeAt(i)}>Remove</button>
          </li>
        ))}
      </ul>
      <button onClick={list.clear}>Clear</button>
      <button onClick={list.reset}>Reset</button>
    </Card>
  );
}
// #endregion

// #region useStateRef
function StateRefDemo() {
  const [count, setCount, countRef] = useStateRef(0);
  const [log, setLog] = useState('Not clicked yet.');

  return (
    <Card name="useStateRef" hint="The ref has the new value before the next render.">
      <button
        onClick={() => {
          setCount(countRef.current + 1);
          // The ref is already new. `count` still holds the value from this render.
          setLog(`Ref is ${countRef.current}, this render still says ${count}.`);
        }}
      >
        Count: {count}
      </button>
      <p>{log}</p>
    </Card>
  );
}
// #endregion

// #region useGlobalState
function CartButton() {
  const [, setCart] = useGlobalState('cart', 0);
  return <button onClick={() => setCart((n) => n + 1)}>Add to cart</button>;
}

function CartBadge() {
  const [cart] = useGlobalState('cart', 0);
  return <p>Items in cart: {cart}</p>;
}

function GlobalStateDemo() {
  return (
    <Card name="useGlobalState" hint="Two separate components share one value, with no provider.">
      <CartButton />
      <CartBadge />
    </Card>
  );
}
// #endregion

// #region useLocalStorage
function LocalStorageDemo() {
  const [visits, setVisits, forgetVisits] = useLocalStorage('hooklink-tour-visits', 0);

  return (
    <Card name="useLocalStorage" hint="Survives a reload. Open a second tab to see it stay in step.">
      <button onClick={() => setVisits((n) => n + 1)}>Saved count: {visits}</button>
      <button onClick={forgetVisits}>Forget</button>
    </Card>
  );
}
// #endregion

// Check once outside React. Some browsers silently discard cookie writes.
function acceptsCookies() {
  const probe = 'hooklink-tour-probe';
  try {
    document.cookie = probe + '=1; Path=/; Max-Age=10; SameSite=Lax';
    const accepted = document.cookie.split('; ').includes(probe + '=1');
    document.cookie = probe + '=; Path=/; Max-Age=0; SameSite=Lax';
    return accepted;
  } catch {
    return false;
  }
}

let cookieCheck: boolean | undefined;
const cookiesAvailable = () => (cookieCheck ??= acceptsCookies());
const noSubscription = () => () => {};

function LocalCookiePreview() {
  const [saved, save, clear] = useLocalStorage('hooklink-tour-preview', {
    language: '', expires: 0,
  });
  return (
    <Card name="useCookie" hint="Set a language preference, switch it, or clear it.">
      <LanguageControls
        language={saved.expires > Date.now() ? saved.language : undefined}
        choose={language => save({ language, expires: Date.now() + 86400000 })}
        clear={clear}
      />
      <small>Local preview · Browser cookies unavailable</small>
    </Card>
  );
}

// #region useCookie
function LanguageControls({ language, choose, clear }: {
  language?: string;
  choose: (language: string) => void;
  clear: () => void;
}) {
  return (
    <>
      <button onClick={() => choose('en')}>English</button>
      <button onClick={() => choose('fr')}>French</button>
      <button onClick={clear}>Clear</button>
      <p aria-live="polite">Language: {language ?? 'not set'}</p>
    </>
  );
}

function CookieDemo() {
  const [language, setLanguage, removeLanguage] = useCookie('hooklink-tour-language');

  return (
    <Card name="useCookie" hint="Set a language preference, switch it, or clear it.">
      <LanguageControls
        language={language}
        choose={value => setLanguage(value, { maxAge: 86400 })}
        clear={() => removeLanguage()}
      />
    </Card>
  );
}
// #endregion

function CookieSlide() {
  // Most browsers accept cookies, so that is what a server shows and the first
  // draw in a browser matches it. A browser that refuses them switches right after.
  const accepted = useSyncExternalStore(noSubscription, cookiesAvailable, () => true);
  return accepted ? <CookieDemo /> : <LocalCookiePreview />;
}

export { BooleanDemo, ObjectStateDemo, ArrayDemo, StateRefDemo, GlobalStateDemo, LocalStorageDemo, CookieSlide as CookieDemo };

// #region useResettableState
function ResettableStateDemo() {
  const [size, setSize, resetSize] = useResettableState(18);

  return (
    <Card name="useResettableState" hint="Change the value, then go back to where it started.">
      <button onClick={() => setSize((s) => s + 2)}>Bigger</button>
      <button onClick={() => setSize((s) => s - 2)}>Smaller</button>
      <button onClick={resetSize}>Reset</button>
      <p style={{ fontSize: size }}>Size: {size}px</p>
    </Card>
  );
}
// #endregion

// #region usePrevious
function PreviousDemo() {
  const [count, setCount] = useState(0);
  const before = usePrevious(count);

  return (
    <Card name="usePrevious" hint="Remembers what the value was before it changed.">
      <button onClick={() => setCount(count + 1)}>Add one</button>
      <button onClick={() => setCount(count + 10)}>Add ten</button>
      <p>Now: {count}. Before: {before ?? 'nothing yet'}.</p>
    </Card>
  );
}
// #endregion

// #region useDerivedState
function useRenderStamp() {
  const ref = useRef<HTMLElement>(null);
  const renders = useRef(0);
  useEffect(() => {
    renders.current++;
    if (ref.current) ref.current.textContent = `Renders: ${renders.current}`;
  });
  return ref;
}

function AddFruit() {
  // Selects nothing, so changing the basket never renders this button again.
  const [, setBasket] = useDerivedState('basket', [], (_items: string[]) => null);
  const stamp = useRenderStamp();

  return (
    <div className="row">
      <button onClick={() => setBasket((items) => [...items, 'fig'])}>Add a fig</button>
      <button onClick={() => setBasket([])}>Empty</button> <small ref={stamp} />
    </div>
  );
}

function BasketLight() {
  // Renders only when the basket turns empty or stops being empty.
  const [hasItems] = useDerivedState('basket', [], (items: string[]) => items.length > 0);
  const stamp = useRenderStamp();

  return (
    <p>
      Basket: {hasItems ? 'has items' : 'empty'} <small ref={stamp} />
    </p>
  );
}

function BasketCount() {
  const [items] = useGlobalState<string[]>('basket', []);
  const stamp = useRenderStamp();

  return (
    <p>
      Items: {items.length} <small ref={stamp} />
    </p>
  );
}

function DerivedStateDemo() {
  return (
    <Card name="useDerivedState" hint="Re-render only when the answer you care about changes.">
      <AddFruit />
      <BasketLight />
      <BasketCount />
    </Card>
  );
}
// #endregion

// #region useStateMachine
const player = {
  initial: 'stopped',
  states: {
    stopped: { play: 'playing' },
    playing: { pause: 'paused', stop: 'stopped' },
    paused: { play: 'playing', stop: 'stopped' },
  },
} as const;

function StateMachineDemo() {
  const { state, send, can } = useStateMachine(player);

  return (
    <Card name="useStateMachine" hint="Only the listed moves are possible.">
      <button onClick={() => send('play')} disabled={!can('play')}>Play</button>
      <button onClick={() => send('pause')} disabled={!can('pause')}>Pause</button>
      <button onClick={() => send('stop')} disabled={!can('stop')}>Stop</button>
      <p>State: {state}</p>
    </Card>
  );
}
// #endregion

export { ResettableStateDemo, PreviousDemo, DerivedStateDemo, StateMachineDemo };
