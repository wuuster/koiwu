import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Copies text. `copied` turns `true` for `resetAfter` milliseconds after a
 * success, and `error` holds what went wrong after a failure. Both describe the
 * latest call to `copy`. Browsers allow this only on secure pages, and usually only in response to a click.
 *
 * @example
 * ```tsx
 * import { useClipboard } from '@koiwu/react-hooklink';
 *
 *
 * export function CopyLink({ url }: { url: string }) {
 *   const { copy, copied } = useClipboard();
 *
 *   return <button onClick={() => copy(url)}>{copied ? 'Copied' : 'Copy link'}</button>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useClipboard.md
 */
export function useClipboard(resetAfter = 2000): {
  copy: (text: string) => Promise<boolean>;
  copied: boolean;
  error: unknown;
} {
  const [result, setResult] = useState<{ copied: boolean; error?: unknown }>();

  const latest = useRef(0);

  const copy = useCallback(async (text: string) => {
    const attempt = ++latest.current;
    // Copies can finish out of order, and only the last one asked for counts.
    const report = (next: { copied: boolean; error?: unknown }) => {
      if (attempt === latest.current) setResult(next);
    };
    try {
      await navigator.clipboard.writeText(text);
      report({ copied: true });
      return true;
    } catch (error) {
      report({ copied: false, error });
      return false;
    }
  }, []);

  // A new result object on each copy restarts the countdown.
  useEffect(() => {
    if (!result?.copied) return;
    const id = setTimeout(() => setResult(undefined), resetAfter);
    return () => clearTimeout(id);
  }, [result, resetAfter]);

  return { copy, copied: result?.copied ?? false, error: result?.error };
}
