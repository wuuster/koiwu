import { fireEvent, render, screen } from '@testing-library/react';
import { startTransition, Suspense, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { usePersistedState } from './usePersistedState';
import type { StorageProvider } from './useStored';

function memory(): StorageProvider {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const click = (label: string) => fireEvent.click(screen.getByText(label));
const never = new Promise<never>(() => {});

// Moves to another storage or key in a transition that waits for something that
// never arrives, so it never reaches the screen.
function setUp(by: 'storage' | 'key') {
  const ada = memory();
  const bo = memory();
  let made = 0;

  function Profile({ storage, name }: { storage: StorageProvider; name: string }) {
    // Each render offers a different initial value, and the first one is kept.
    const [value] = usePersistedState(by === 'key' ? name : 'profile', { id: ++made }, { storage });
    return <p data-testid="initial">{value.id}</p>;
  }
  function Waiting({ waiting }: { waiting: boolean }) {
    if (waiting) throw never;
    return null;
  }
  function App() {
    const [other, setOther] = useState(false);
    const [renders, setRenders] = useState(0);
    return (
      <>
        <button onClick={() => startTransition(() => setOther(true))}>switch</button>
        <button onClick={() => setRenders(renders + 1)}>render again</button>
        <Suspense fallback="waiting">
          <Waiting waiting={other} />
        </Suspense>
        <Profile storage={by === 'storage' && other ? bo : ada} name={other ? 'bo' : 'ada'} />
      </>
    );
  }
  return App;
}

describe('the initial value of a stored hook', () => {
  it.each(['storage', 'key'] as const)(
    'is not changed by a move to another %s that never reaches the screen',
    async (by) => {
      const App = setUp(by);
      render(<App />);
      const first = screen.getByTestId('initial').textContent;

      click('switch');
      click('render again');

      expect(screen.getByTestId('initial').textContent).toBe(first);
    },
  );
});
