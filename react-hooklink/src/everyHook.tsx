import * as hooks from './index';

// Shared by the server rendering and hydration tests: one app using every hook.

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
  const { loading } = hooks.useAsync(() => new Promise<never>(noop));
  const [reduced] = hooks.useAsyncReducer((state: number) => state, 7);
  const [counted] = useCounter();
  const name = useName();
  const total = useStore((state) => state.total);

  const previous = hooks.usePrevious(1);
  const [resettable] = hooks.useResettableState('reset');
  const [positive] = hooks.useDerivedState('derived', 2, (value) => value > 0);
  const { state: door } = hooks.useStateMachine({
    initial: 'closed',
    states: { closed: { open: 'closed' } },
  });
  const [persisted] = hooks.usePersistedState('persisted', 'kept');
  const [session] = hooks.useSessionStorage('session', 'tab');
  const throttled = hooks.useThrottle('t', 100);
  const idle = hooks.useIdle(1000);
  const { ref: viewRef, isIntersecting } = hooks.useIntersectionObserver<HTMLSpanElement>();
  const { copied } = hooks.useClipboard();
  const online = hooks.useOnlineStatus();
  const { ref: boxRef, width: boxWidth } = hooks.useElementSize<HTMLElement>();
  const { width: screenWidth } = hooks.useWindowSize();
  const [tab] = hooks.useURLState('tab', 'home');
  const visible = hooks.usePageVisibility();
  const reducedMotion = hooks.useReducedMotion();
  hooks.useScrollLock(false);
  hooks.useRestoreFocus();
  const trapRef = hooks.useFocusTrap<HTMLElement>(false);
  const inertRef = hooks.useInert<HTMLElement>(false);
  const announce = hooks.useAnnouncer();
  const { activeIndex, getContainerProps, getItemProps } = hooks.useRovingTabIndex<HTMLElement>();
  const { ref: focusRef, focusVisible } = hooks.useFocusVisible<HTMLButtonElement>();
  const form = hooks.useForm({ initialValues: { name: 'Ada', tags: ['x', 'y'] } });
  const nameField = hooks.useField(form, 'name');
  const tags = hooks.useFieldArray(form, 'tags');
  const watched = hooks.useWatch(form, 'name');
  const { submitCount } = hooks.useFormState(form);
  const { valid } = hooks.useValidation('v', { validate: (value) => (value ? undefined : 'Required') });
  const { dirty } = hooks.useDirtyState('d');
  const { status: saving } = hooks.useAutoSave('s', noop);
  const wizard = hooks.useMultiStepForm(['one', 'two'] as const);

  const values = [flag.value, user.name, items.join(''), count, query];
  const browserValues = [element === null, wide, y, saved, theme];
  const sharedValues = [shared, loading, reduced, counted, name, total];
  const added = [previous ?? 'none', resettable, positive, door, persisted, session, throttled];
  const readings = [idle, isIntersecting, copied, online, boxWidth, screenWidth];
  const access = [reducedMotion, activeIndex, focusVisible, typeof announce];
  const forms = [nameField.value, tags.length, watched, submitCount, valid, dirty, saving, wizard.step];

  return (
    <div ref={outsideRef}>
      <div ref={elementRef}>{[...values, ...browserValues, ...sharedValues].join(' ')}</div>
      <span ref={viewRef}>{[...added, ...readings, tab, visible, ...access].join(' ')}</span>
      <i ref={boxRef} />
      <section ref={trapRef}>
        <button ref={focusRef}>trapped</button>
      </section>
      <aside ref={inertRef} />
      <form {...form.formProps}>
        <input aria-label="name" {...nameField.props} />
        <input aria-label="name again" {...form.field('name')} />
        <p>{forms.join(' ')}</p>
      </form>
      <nav {...getContainerProps()}>
        <button {...getItemProps(0)}>first</button>
        <button {...getItemProps(1)}>second</button>
      </nav>
    </div>
  );
}

export const everyHook = (
  <NameProvider value="context">
    <StoreProvider value={{ total: 9 }}>
      <App />
    </StoreProvider>
  </NameProvider>
);

export const serverText = [
  'true Koi ab 1 q true true 0 5 dark global true 7 3 context 9',
  'none reset true closed kept tab t false false false true 0 0 home true true 0 false function',
  'Ada 2 Ada 0 true false idle one',
];
