import { usePersistedState, type StorageProvider } from '@koiwu/react-hooklink';
import { startTransition, Suspense, useState } from 'react';

const memory = (): StorageProvider => {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
};

const ada = memory();
const bo = memory();
const never = new Promise<never>(() => {});
let made = 0;
const nextId = () => ++made;

function Profile({ storage, name, byKey }: { storage: StorageProvider; name: string; byKey: boolean }) {
  // Each render offers a different initial value, and the first one is kept.
  const [value] = usePersistedState(byKey ? name : 'profile', { id: nextId() }, { storage });
  return <p id="initial">{value.id}</p>;
}

// Waits for something that never arrives, so a transition to it never finishes.
function Waiting({ waiting }: { waiting: boolean }) {
  if (waiting) throw never;
  return null;
}

export function Initial() {
  const byKey = new URLSearchParams(location.search).get('by') === 'key';
  const [other, setOther] = useState(false);
  const [renders, setRenders] = useState(0);

  return (
    <>
      <button onClick={() => startTransition(() => setOther(true))}>switch</button>
      <button onClick={() => setRenders(renders + 1)}>render again</button>
      <p id="renders">{renders}</p>
      <Suspense fallback="waiting">
        <Waiting waiting={other} />
      </Suspense>
      <Profile storage={!byKey && other ? bo : ada} name={other ? 'bo' : 'ada'} byKey={byKey} />
    </>
  );
}
