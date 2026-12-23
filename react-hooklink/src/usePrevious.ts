import { useState } from 'react';

/**
 * The value from before the latest change, or `undefined` before any change.
 * Pass a primitive or memoized value: a new object made on every render would
 * count as a change each time and loop.
 *
 * @example
 * ```tsx
 * import { usePrevious } from '@koiwu/react-hooklink';
 *
 *
 * export function Price({ amount }: { amount: number }) {
 *   const before = usePrevious(amount);
 *
 *   return (
 *     <p>
 *       {amount} {before !== undefined && <del>{before}</del>}
 *     </p>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/usePrevious.md
 */
export function usePrevious<T>(value: T): T | undefined {
  const [seen, setSeen] = useState<{ value: T; previous?: T }>(() => ({ value }));

  if (!Object.is(seen.value, value)) {
    // Adjusting state during render, so no frame shows an outdated pair.
    setSeen({ value, previous: seen.value });
    return seen.value;
  }

  return seen.previous;
}
