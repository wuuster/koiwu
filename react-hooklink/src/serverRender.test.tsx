// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as hooks from './index';

const noop = () => {};

const [NameProvider, useName] = hooks.createStrictContext<string>('Name');
const [StoreProvider, useStore] = hooks.createSelectableContext<{ total: number }>('Store');
const useCounter = hooks.createReducerHook(3, { add: (count) => count + 1 });

function App() {
  const flag = hooks.useBoolean(true);
  const [user] = hooks.useObjectState({ name: 'Koi' });
  const { items } = hooks.useArray(['a', 'b']);
  const [count] = hooks.useStateRef(1);
  const query = hooks.useDebounce('q', 100);
  hooks.useEventCallback(noop);
  hooks.useTimeout(noop, 100);
  hooks.useInterval(noop, 100);
  hooks.useEventListener('resize', noop);
  hooks.useKeyStroke('esc', noop);
  const outsideRef = hooks.useClickOutside<HTMLDivElement>(noop);
  const [element, elementRef] = hooks.useElement<HTMLDivElement>();
  const wide = hooks.useMediaQuery('(min-width: 600px)', true);
  const { y } = hooks.useScroll();
  const [saved] = hooks.useLocalStorage('count', 5);
  const [theme] = hooks.useCookie('theme', 'dark');
  const [shared] = hooks.useGlobalState('server', 'global');
  const { loading } = hooks.useAsync(() => Promise.resolve(1));
  const [reduced] = hooks.useAsyncReducer((state: number) => state, 7);
  const [counted] = useCounter();
  const name = useName();
  const total = useStore((state) => state.total);

  const values = [flag.value, user.name, items.join(''), count, query];
  const browserValues = [element === null, wide, y, saved, theme];
  const sharedValues = [shared, loading, reduced, counted, name, total];

  return (
    <div ref={outsideRef}>
      <div ref={elementRef}>{[...values, ...browserValues, ...sharedValues].join(' ')}</div>
    </div>
  );
}

describe('server rendering', () => {
  it('renders every hook without a browser or warnings', () => {
    const log = vi.spyOn(console, 'error');
    expect(typeof window).toBe('undefined');

    const html = renderToString(
      <NameProvider value="context">
        <StoreProvider value={{ total: 9 }}>
          <App />
        </StoreProvider>
      </NameProvider>,
    );

    expect(html).toContain('true Koi ab 1 q true true 0 5 dark global true 7 3 context 9');
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
