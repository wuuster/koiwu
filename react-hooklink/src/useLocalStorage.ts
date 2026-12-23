import { useInspectable } from './inspect';
import { local, useStored, type StoredState } from './useStored';

/**
 * Like `useState`, but saved in `localStorage` as JSON and shared by every
 * component using the same `key`. `initialValue` is used when nothing is saved,
 * the saved text is not valid JSON, or during server rendering. The shape of
 * saved data is not checked, and a `Date` comes back as a string.
 *
 * @example
 * ```tsx
 * import { useLocalStorage } from '@koiwu/react-hooklink';
 *
 * export function ThemeToggle() {
 *   const [theme, setTheme, forgetTheme] = useLocalStorage('theme', 'light');
 *
 *   return (
 *     <>
 *       <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme}</button>
 *       <button onClick={forgetTheme}>Forget</button>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useLocalStorage.md
 */
export function useLocalStorage<T>(key: string, initialValue: T): StoredState<T> {
  const stored = useStored(local, key, initialValue);
  useInspectable('useLocalStorage', stored[0], key);
  return stored;
}
