import { Component, memo, useEffect, useRef, type ReactNode } from 'react';
import { createSelectableContext, createStrictContext, useBoolean, useObjectState } from '@koiwu/react-hooklink';
import { Card } from '../Card';

// #region createStrictContext
const [NameProvider, useName] = createStrictContext<string>('Name');

function Greeting() {
  return <p>Hello, {useName()}.</p>;
}

class ShowError extends Component<{ children: ReactNode }, { message: string }> {
  state = { message: '' };

  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }

  render() {
    const { message } = this.state;
    return message ? <p className="error">{message}</p> : this.props.children;
  }
}

function StrictContextDemo() {
  const broken = useBoolean();

  return (
    <Card name="createStrictContext" hint="A missing provider gives a clear error.">
      <NameProvider value="Koi">
        <Greeting />
      </NameProvider>
      <button onClick={broken.toggle}>{broken.value ? 'Hide' : 'Try it without a provider'}</button>
      {broken.value && (
        <ShowError>
          <Greeting />
        </ShowError>
      )}
    </Card>
  );
}
// #endregion

// #region createSelectableContext
interface Store {
  user: string;
  count: number;
}

const [StoreProvider, useStore] = createSelectableContext<Store>('Store');

function useRenderStamp() {
  const ref = useRef<HTMLElement>(null);
  const renders = useRef(0);
  useEffect(() => {
    renders.current++;
    if (ref.current) ref.current.textContent = `Renders: ${renders.current}`;
  });
  return ref;
}

const UserName = memo(function UserName() {
  const user = useStore((store) => store.user);
  const stamp = useRenderStamp();

  return (
    <p>
      User: {user} <small ref={stamp} />
    </p>
  );
});

const Count = memo(function Count() {
  const count = useStore((store) => store.count);
  const stamp = useRenderStamp();

  return (
    <p>
      Count: {count} <small ref={stamp} />
    </p>
  );
});

function SelectableContextDemo() {
  const [store, update] = useObjectState<Store>({ user: 'Koi', count: 0 });

  return (
    <Card name="createSelectableContext" hint="Only the line whose value changed renders again.">
      <StoreProvider value={store}>
        <button onClick={() => update((s) => ({ count: s.count + 1 }))}>
          Count up
        </button>
        <button onClick={() => update((s) => ({ user: s.user === 'Koi' ? 'Lofa' : 'Koi' }))}>
          Switch user
        </button>
        <UserName />
        <Count />
      </StoreProvider>
    </Card>
  );
}
// #endregion

export { StrictContextDemo, SelectableContextDemo };
