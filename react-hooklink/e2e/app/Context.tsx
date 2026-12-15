import { createSelectableContext } from '@koiwu/react-hooklink';
import { memo, startTransition, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { record } from './events';

interface State {
  people: Record<string, string>;
  selected: string;
}

const [PeopleProvider, usePeople] = createSelectableContext<State>('People');
const before: State = { people: { a: 'Ada' }, selected: 'a' };
const after: State = { people: { a: 'Ada', b: 'Bo' }, selected: 'b' };

// Re-renders by itself when clicked, without its parent.
const Count = memo(function Count() {
  const [clicks, setClicks] = useState(0);
  const count = usePeople((state) => Object.keys(state.people).length);
  record(`count:${clicks}:${count}`);
  return (
    <button id="count" onClick={() => setClicks(clicks + 1)}>
      {count}
    </button>
  );
});

let watching = false;

// Stays busy long enough for React to pause, and says when it has: this message
// is queued ahead of the one React sends itself to carry on.
function holdUp() {
  if (!watching) {
    watching = true;
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      record('paused');
      if (location.search.includes('click')) document.getElementById('count')!.click();
    };
    channel.port2.postMessage(null);
  }
  const end = performance.now() + 60;
  while (performance.now() < end);
}

function Slow({ when }: { when: boolean }) {
  if (when) holdUp();
  return null;
}

function Detail({ id }: { id: string }) {
  const name = usePeople((state) => state.people[id] ?? 'nobody');
  record(`render:${id}:${name}`);
  useLayoutEffect(() => record(`layout:${id}:${name}`), [id, name]);
  useEffect(() => record(`effect:${id}:${name}`), [id, name]);
  return <p id="detail">{name}</p>;
}

export function PausedTransition() {
  const [state, setState] = useState(before);

  return (
    <PeopleProvider value={state}>
      <button onClick={() => startTransition(() => setState(after))}>switch</button>
      <Count />
      <Slow when={state.selected === 'b'} />
      <Detail id={state.selected} />
    </PeopleProvider>
  );
}

const [AccountProvider, useAccount] = createSelectableContext<string>('Account');
const never = new Promise<never>(() => {});

const Consumer = memo(function Consumer() {
  const [clicks, setClicks] = useState(0);
  const [strict, setStrict] = useState(false);
  const account = useAccount((name) => {
    // Stands in for a selector that needs something only newer data has.
    if (strict && name === 'Ada') throw new Error('not in this data');
    return name;
  });

  return (
    <>
      <p id="consumer">{account}</p>
      <p id="clicks">{clicks}</p>
      <button onClick={() => setClicks(clicks + 1)}>render again</button>
      <button onClick={() => setStrict(true)}>need newer data</button>
    </>
  );
});

function Loading({ account }: { account: string }) {
  if (account === 'Bo') throw never;
  return null;
}

export function SuspendedTransition() {
  const [account, setAccount] = useState('Ada');

  return (
    <AccountProvider value={account}>
      <button onClick={() => startTransition(() => setAccount('Bo'))}>switch</button>
      <p id="parent">{account}</p>
      <Consumer />
      <Suspense fallback="loading">
        <Loading account={account} />
      </Suspense>
    </AccountProvider>
  );
}
