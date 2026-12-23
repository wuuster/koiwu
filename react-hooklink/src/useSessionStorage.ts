import { useInspectable } from './inspect';
import { session, useStored, type StoredState } from './useStored';

/**
 * Like `useLocalStorage`, but the value lasts only as long as the browser tab.
 *
 * @example
 * ```tsx
 * import { useSessionStorage } from '@koiwu/react-hooklink';
 *
 *
 * export function Wizard() {
 *   const [step, setStep] = useSessionStorage('step', 1);
 *
 *   return <button onClick={() => setStep((current) => current + 1)}>Step {step}</button>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useSessionStorage.md
 */
export function useSessionStorage<T>(key: string, initialValue: T): StoredState<T> {
  const stored = useStored(session, key, initialValue);
  useInspectable('useSessionStorage', stored[0], key);
  return stored;
}
