import { useEffect, useState } from 'react';

/**
 * Returns `value` once it has stopped changing for `delay` milliseconds.
 * Pass a primitive or memoized value: a new object on every render never settles.
 *
 * @example
 * ```tsx
 * import { useState } from 'react';
 * import { useDebounce } from '@koiwu/react-hooklink';
 *
 * export function Search() {
 *   const [text, setText] = useState('');
 *   const query = useDebounce(text, 300);
 *
 *   return (
 *     <>
 *       <input value={text} onChange={(e) => setText(e.target.value)} />
 *       <p>Searching for: {query}</p>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useDebounce.md
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(() => value);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(() => value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);

  return debounced;
}
