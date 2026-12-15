import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { memo, startTransition, Suspense, useEffect, useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createSelectableContext } from './createSelectableContext';

interface State {
  count: number;
  name: string;
  labels: Record<string, string>;
}

const [StoreProvider, useStore] = createSelectableContext<State>('Store');
const initial: State = { count: 0, name: 'Koi', labels: { a: 'ay' } };

// Children are passed in, so they only re-render if the context makes them.
function App({ children }: { children: ReactNode }) {
  const [state, setState] = useState(initial);

  return (
    <StoreProvider value={state}>
      <button onClick={() => setState((s) => ({ ...s, count: s.count + 1 }))}>count</button>
      <button onClick={() => setState((s) => ({ ...s, name: 'Fish' }))}>rename</button>
      {children}
    </StoreProvider>
  );
}

const Count = memo(function Count({ onRender }: { onRender: () => void }) {
  const count = useStore((s) => s.count);
  onRender();
  return <p>count is {count}</p>;
});

const Name = memo(function Name({ onRender }: { onRender: () => void }) {
  const name = useStore((s) => s.name);
  onRender();
  return <p>name is {name}</p>;
});

const sameTotal = (a: { total: number }, b: { total: number }) => a.total === b.total;

const Total = memo(function Total({ onRender }: { onRender: () => void }) {
  // Builds a new object every call.
  const summary = useStore((s) => ({ total: s.count }), sameTotal);
  onRender();
  return <p>total is {summary.total}</p>;
});

const click = (label: string) => fireEvent.click(screen.getByText(label));

// Node's own, which React uses here to carry on after a pause.
declare const setImmediate: (callback: () => void) => void;

describe('createSelectableContext', () => {
  it('re-renders only the consumers whose selection changed', () => {
    const onCount = vi.fn<() => void>();
    const onName = vi.fn<() => void>();
    render(
      <App>
        <Count onRender={onCount} />
        <Name onRender={onName} />
      </App>,
    );
    onCount.mockClear();
    onName.mockClear();

    click('count');

    expect(screen.getByText('count is 1')).toBeDefined();
    expect(onCount).toHaveBeenCalled();
    expect(onName).not.toHaveBeenCalled();
  });

  it('compares selections with isEqual', () => {
    const onTotal = vi.fn<() => void>();
    render(
      <App>
        <Total onRender={onTotal} />
      </App>,
    );
    onTotal.mockClear();

    click('rename');
    expect(onTotal).not.toHaveBeenCalled();

    click('count');
    expect(screen.getByText('total is 1')).toBeDefined();
  });

  it('does not loop when a selector builds a new object and has no isEqual', () => {
    function Pair() {
      const pair = useStore((s) => [s.count, s.name]);
      return <p>pair is {pair.join(' ')}</p>;
    }
    render(
      <App>
        <Pair />
      </App>,
    );

    click('count');

    expect(screen.getByText('pair is 1 Koi')).toBeDefined();
  });

  it('gives a row added in the same update the new value', () => {
    function Row({ id }: { id: string }) {
      // Would throw if it read the value from before the row existed.
      const label = useStore((s) => s.labels[id]!.toUpperCase());
      return <li>{label}</li>;
    }
    function List() {
      const [labels, setLabels] = useState(initial.labels);
      return (
        <StoreProvider value={{ ...initial, labels }}>
          <button onClick={() => setLabels({ ...labels, b: 'bee' })}>add</button>
          <ul>
            {Object.keys(labels).map((id) => (
              <Row key={id} id={id} />
            ))}
          </ul>
        </StoreProvider>
      );
    }
    render(<List />);

    click('add');

    expect(screen.getByText('BEE')).toBeDefined();
  });

  it('keeps a transition that is still loading off the screen', async () => {
    const [Provider, useAccount] = createSelectableContext<{ account: string }>('Account');
    const never = new Promise<never>(() => {});

    const Early = memo(function Early() {
      const [, setTimes] = useState(0);
      return (
        <>
          <button onClick={() => setTimes((times) => times + 1)}>render early</button>
          <p data-testid="early">{useAccount((s) => s.account)}</p>
        </>
      );
    });
    function Late() {
      return <p data-testid="late">{useAccount((s) => s.account)}</p>;
    }
    function Slot() {
      const [shown, setShown] = useState(false);
      return (
        <>
          <button onClick={() => setShown(true)}>add late</button>
          {shown && <Late />}
        </>
      );
    }
    function Loading({ account }: { account: string }) {
      if (account === 'B') throw never;
      return null;
    }
    function App() {
      const [account, setAccount] = useState('A');
      return (
        <Provider value={{ account }}>
          <button onClick={() => startTransition(() => setAccount('B'))}>switch</button>
          <p data-testid="parent">{account}</p>
          <Early />
          <Slot />
          <Suspense fallback="wait">
            <Loading account={account} />
          </Suspense>
        </Provider>
      );
    }
    render(<App />);

    await act(async () => click('switch'));
    await act(async () => click('render early'));
    await act(async () => click('add late'));

    for (const id of ['parent', 'early', 'late']) {
      expect(screen.getByTestId(id).textContent).toBe('A');
    }
  });

  it('never shows a component a new prop with the data from before it', async () => {
    type People = Record<string, string>;
    const [Provider, usePeople] = createSelectableContext<People>('People');
    const seen = vi.fn<(name: string) => void>();
    function Detail({ id }: { id: string }) {
      const name = usePeople((people) => people[id] ?? 'nobody');
      useEffect(() => seen(name), [name]);
      return <p>{name}</p>;
    }
    function App() {
      const [state, setState] = useState({ people: { a: 'Ada' } as People, id: 'a' });
      return (
        <Provider value={state.people}>
          <button onClick={() => setState({ people: { ...state.people, b: 'Bo' }, id: 'b' })}>
            add
          </button>
          <Detail id={state.id} />
        </Provider>
      );
    }
    render(<App />);
    seen.mockClear();

    await act(async () => click('add'));

    expect(seen.mock.calls).toEqual([['Bo']]);
  });

  it('redoes a paused transition in one go, so no effect sees old data', async () => {
    interface People {
      names: Record<string, string>;
      id: string;
    }
    const [Provider, usePeople] = createSelectableContext<People>('People');
    const events: string[] = [];
    const note = (event: string) => void events.push(event);
    let watching = false;
    // Stays busy long enough for React to pause, and notes when it has.
    const holdUp = () => {
      if (!watching) {
        watching = true;
        setImmediate(() => note('paused'));
      }
      const end = performance.now() + 30;
      while (performance.now() < end);
    };

    function Slow({ when }: { when: boolean }) {
      if (when) holdUp();
      return null;
    }
    function Detail({ id }: { id: string }) {
      const name = usePeople((people) => people.names[id] ?? 'nobody');
      note(`render:${id}`);
      useEffect(() => note(`effect:${id}:${name}`), [id, name]);
      return <p>{name}</p>;
    }
    function App() {
      const [people, setPeople] = useState<People>({ names: { a: 'Ada' }, id: 'a' });
      return (
        <Provider value={people}>
          <button
            onClick={() =>
              startTransition(() => setPeople({ names: { a: 'Ada', b: 'Bo' }, id: 'b' }))
            }
          >
            switch
          </button>
          <Slow when={people.id === 'b'} />
          <Detail id={people.id} />
        </Provider>
      );
    }
    render(<App />);
    events.length = 0;

    // Without act, React schedules the work itself and can pause partway.
    const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const acting = environment.IS_REACT_ACT_ENVIRONMENT;
    environment.IS_REACT_ACT_ENVIRONMENT = false;
    screen.getByText('switch').click();
    await vi.waitFor(() => expect(events).toContain('effect:b:Bo'));
    environment.IS_REACT_ACT_ENVIRONMENT = acting;

    expect(events).toContain('paused');
    expect(events.indexOf('paused')).toBeLessThan(events.indexOf('render:b'));
    expect(events.filter((event) => event.startsWith('effect:'))).toEqual(['effect:b:Bo']);
  });

  it('never shows newer data beside the old screen when a selector throws', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const [Provider, useAccount] = createSelectableContext<string>('Account');
    const never = new Promise<never>(() => {});

    const Consumer = memo(function Consumer() {
      const [strict, setStrict] = useState(false);
      const account = useAccount((name) => {
        // Stands in for a selector that needs something only newer data has.
        if (strict && name === 'Ada') throw new Error('not in this data');
        return name;
      });
      return (
        <>
          <button onClick={() => setStrict(true)}>need newer data</button>
          <p data-testid="consumer">{account}</p>
        </>
      );
    });
    function Loading({ account }: { account: string }) {
      if (account === 'Bo') throw never;
      return null;
    }
    function App() {
      const [account, setAccount] = useState('Ada');
      return (
        <Provider value={account}>
          <button onClick={() => startTransition(() => setAccount('Bo'))}>switch</button>
          <p data-testid="parent">{account}</p>
          <Consumer />
          <Suspense fallback="wait">
            <Loading account={account} />
          </Suspense>
        </Provider>
      );
    }
    render(<App />);

    await act(async () => click('switch'));
    await act(async () => click('need newer data'));

    expect(screen.getByTestId('consumer').textContent).toBe(
      screen.getByTestId('parent').textContent,
    );
    log.mockRestore();
  });

  it('passes on an error the selector throws for any value', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const useBroken = () =>
      useStore(() => {
        throw new Error('broken selector');
      });

    expect(() =>
      renderHook(useBroken, {
        wrapper: ({ children }) => <StoreProvider value={initial}>{children}</StoreProvider>,
      }),
    ).toThrow('broken selector');

    log.mockRestore();
  });

  it('throws a clear error without a provider', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(() => useStore((s) => s.count))).toThrow(
      'No provider found for the "Store" context',
    );

    log.mockRestore();
  });
});
