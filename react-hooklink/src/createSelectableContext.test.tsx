import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { memo, useState, type ReactNode } from 'react';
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

  it('throws a clear error without a provider', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(() => useStore((s) => s.count))).toThrow(
      'No provider found for the "Store" context',
    );

    log.mockRestore();
  });
});
