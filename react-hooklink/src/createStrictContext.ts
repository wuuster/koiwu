import { createContext, createElement, useContext, type ReactElement, type ReactNode } from 'react';
import { useInspectable } from './inspect';

export interface ContextProviderProps<T> {
  value: T;
  children?: ReactNode;
}

/** Internal: shared by the context helpers, not exported from the package. */
export const missingProvider = (name: string) =>
  new Error(`No provider found for the "${name}" context. Wrap this component in its provider.`);

// A unique marker, so `undefined` and `null` stay valid context values.
const MISSING = Symbol('missing provider');

/**
 * A context whose hook throws a clear error outside its provider, instead of
 * silently returning a default. Call it outside your components.
 *
 * const [ThemeProvider, useTheme] = createStrictContext<Theme>('Theme');
 *
 * @example
 * ```tsx
 * import { createStrictContext } from '@koiwu/react-hooklink';
 *
 * const [ThemeProvider, useTheme] = createStrictContext<'light' | 'dark'>('Theme');
 *
 * function Label() {
 *   return <p>Theme: {useTheme()}</p>;
 * }
 *
 * export function App() {
 *   return (
 *     <ThemeProvider value="dark">
 *       <Label />
 *     </ThemeProvider>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/createStrictContext.md
 */
export function createStrictContext<T>(
  name: string,
): readonly [(props: ContextProviderProps<T>) => ReactElement, () => T] {
  const Context = createContext<T | typeof MISSING>(MISSING);
  Context.displayName = name;

  function Provider({ value, children }: ContextProviderProps<T>) {
    useInspectable('createStrictContext', value, name);
    return createElement(Context.Provider, { value }, children);
  }

  function useStrictContext(): T {
    const value = useContext(Context);
    if (value === MISSING) throw missingProvider(name);
    return value;
  }

  return [Provider, useStrictContext];
}
