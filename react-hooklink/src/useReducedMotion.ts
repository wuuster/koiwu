import { useMediaQuery } from './useMediaQuery';

/**
 * Whether the user has asked their system for less motion. `serverValue` is used
 * during server rendering, where there is no setting to read. It is `true` by
 * default, so the calm version renders first and motion starts only once the
 * browser says it is welcome.
 *
 * @example
 * ```tsx
 * import { useReducedMotion } from '@koiwu/react-hooklink';
 *
 * export function Welcome() {
 *   const reduced = useReducedMotion();
 *
 *   return <h1 className={reduced ? 'title' : 'title slide-in'}>Welcome back</h1>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useReducedMotion.md
 */
export function useReducedMotion(serverValue = true): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)', serverValue);
}
