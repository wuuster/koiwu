import { describe, expectTypeOf, it } from 'vitest';
import {
  useAnnouncer,
  useAsync,
  useDerivedState,
  useElementSize,
  useFocusTrap,
  useFocusVisible,
  useGlobalState,
  useInert,
  usePersistedState,
  usePrevious,
  useReducedMotion,
  useRestoreFocus,
  useRovingTabIndex,
  useScrollLock,
  useStateMachine,
  useURLState,
} from './index';

// Checked by `npm run typecheck`. This function is never called.
function useInferredTypes() {
  expectTypeOf(usePrevious(1)).toEqualTypeOf<number | undefined>();

  const [hasItems, setItems] = useDerivedState('cart', [], (items: string[]) => items.length > 0);
  expectTypeOf(hasItems).toEqualTypeOf<boolean>();
  setItems(['apple']);

  const [first] = useDerivedState('list', ['a'], (items) => items[0]);
  expectTypeOf(first).toEqualTypeOf<string | undefined>();

  const [count] = useGlobalState('count', 0);
  expectTypeOf(count).toEqualTypeOf<number>();

  const [name, setName, removeName] = usePersistedState('name', 'Koi');
  expectTypeOf(name).toEqualTypeOf<string>();
  expectTypeOf(removeName).toEqualTypeOf<() => void>();
  // @ts-expect-error a number is not a string
  setName(1);

  const [tab] = useURLState('tab');
  expectTypeOf(tab).toEqualTypeOf<string>();

  expectTypeOf(useAsync(async () => 1).data).toEqualTypeOf<number | undefined>();
  expectTypeOf(useElementSize<HTMLDivElement>().ref).parameter(0).toEqualTypeOf<HTMLDivElement | null>();

  const door = useStateMachine({
    initial: 'closed',
    states: { closed: { open: 'opened' }, opened: { close: 'closed' } },
  });
  expectTypeOf(door.state).toEqualTypeOf<'closed' | 'opened'>();
  expectTypeOf(door.send).parameter(0).toEqualTypeOf<'open' | 'close'>();
  // @ts-expect-error no state handles this event
  door.send('lock');

  useStateMachine({
    // @ts-expect-error there is no such state to start in
    initial: 'missing',
    states: { closed: {} },
  });

  useStateMachine({
    initial: 'closed',
    // @ts-expect-error there is no such state to move to
    states: { closed: { open: 'missing' } },
  });

  // Accessibility.
  expectTypeOf(useReducedMotion()).toEqualTypeOf<boolean>();
  expectTypeOf(useScrollLock()).toEqualTypeOf<void>();
  expectTypeOf(useRestoreFocus(true, { keepMovedFocus: true })).toEqualTypeOf<void>();
  // @ts-expect-error not an option
  useRestoreFocus(true, { restore: true });

  // The element type reaches the ref, so it can only go on that kind of element.
  expectTypeOf(useFocusTrap<HTMLDialogElement>()).parameter(0).toEqualTypeOf<HTMLDialogElement | null>();
  expectTypeOf(useInert<HTMLDivElement>(true, { keep: '.menu' }))
    .parameter(0)
    .toEqualTypeOf<HTMLDivElement | null>();
  // @ts-expect-error `initialFocus` is a position, not a boolean
  useFocusTrap(true, { initialFocus: true });
  expectTypeOf(useFocusVisible<HTMLButtonElement>().ref)
    .parameter(0)
    .toEqualTypeOf<HTMLButtonElement | null>();
  expectTypeOf(useFocusVisible().focusVisible).toEqualTypeOf<boolean>();

  const announce = useAnnouncer();
  expectTypeOf(announce).parameter(1).toEqualTypeOf<'polite' | 'assertive' | undefined>();
  // @ts-expect-error not a priority
  announce('Saved', 'loud');

  const roving = useRovingTabIndex<HTMLUListElement>({ orientation: 'vertical', skipDisabled: true });
  expectTypeOf(roving.activeIndex).toEqualTypeOf<number>();
  expectTypeOf(roving.getItemProps(0).tabIndex).toEqualTypeOf<0 | -1>();
  expectTypeOf(roving.getContainerProps().ref).parameter(0).toEqualTypeOf<HTMLUListElement | null>();
  // @ts-expect-error not an orientation
  useRovingTabIndex({ orientation: 'diagonal' });
}

describe('types', () => {
  it('are checked by the type checker', () => {
    expectTypeOf(useInferredTypes).toBeFunction();
  });
});
