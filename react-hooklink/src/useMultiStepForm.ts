import { useEffect, useRef, useState } from 'react';
import { useEventCallback } from './useEventCallback';

export interface MultiStepOptions<Step extends string> {
  /** Where to start. Default: the first step. */
  initialStep?: Step;
  /**
   * Called before moving forward from a step. Return `false`, or a promise of `false`, to stay.
   * Typically `(step) => form.validate(fieldsOf[step])`. A check that throws counts as `false`.
   */
  validateStep?: (step: Step, index: number) => boolean | Promise<boolean>;
}

export interface MultiStepForm<Step extends string> {
  step: Step;
  index: number;
  count: number;
  isFirst: boolean;
  isLast: boolean;
  /** Steps that passed `validateStep` and were left behind, in order. */
  completed: readonly Step[];
  /** A step is being checked. Further `next` and `goTo` calls are ignored until it finishes. */
  checking: boolean;
  /** Checks this step, then moves on. Resolves to whether it moved. On the last step it checks and stays. */
  next: () => Promise<boolean>;
  back: () => void;
  /** Backwards at once. Forwards, every step on the way is checked in order, and it stops at the first that says no. */
  goTo: (step: Step) => Promise<boolean>;
}

/**
 * The position in a form that has steps, with a check before each step is left.
 *
 * const wizard = useMultiStepForm(['account', 'payment', 'review'] as const, { validateStep });
 */
export function useMultiStepForm<const Step extends string>(
  steps: readonly Step[],
  options: MultiStepOptions<Step> = {},
): MultiStepForm<Step> {
  const [position, setPosition] = useState(() => Math.max(0, options.initialStep ? steps.indexOf(options.initialStep) : 0));
  const [completed, setCompleted] = useState<readonly Step[]>([]);
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const index = Math.min(position, steps.length - 1);
  const step = steps[index] as Step;
  const check = useEventCallback(options.validateStep ?? (() => true));

  // Checks each step from here up to (not including) `to`, in order, and stops at the first that says no.
  // The last step is checked too, though there is nowhere further to go.
  const walk = useEventCallback(async (to: number): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    setChecking(true);
    const passed: Step[] = [];
    let at = index;
    try {
      while (at < Math.min(to, steps.length)) {
        if ((await check(steps[at] as Step, at)) !== true) break;
        passed.push(steps[at] as Step);
        at++;
      }
    } catch {
      // A check that throws counts as a no.
    } finally {
      busy.current = false;
    }
    if (!alive.current) return false;
    setChecking(false);
    if (passed.length > 0) setCompleted((done) => [...done, ...passed.filter((name) => !done.includes(name))]);
    const arrived = Math.min(at, steps.length - 1);
    if (arrived !== index) setPosition(arrived);
    return at >= to && to < steps.length;
  });

  const next = useEventCallback(() => walk(index + 1));

  const goTo = useEventCallback(async (target: Step): Promise<boolean> => {
    const to = steps.indexOf(target);
    if (to < 0) return false;
    if (to <= index) {
      setPosition(to);
      return true;
    }
    return walk(to);
  });

  return {
    step,
    index,
    count: steps.length,
    isFirst: index === 0,
    isLast: index === steps.length - 1,
    completed,
    checking,
    next,
    back: () => setPosition(Math.max(0, index - 1)),
    goTo,
  };
}
