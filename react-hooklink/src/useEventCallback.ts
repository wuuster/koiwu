import { useCallback, useInsertionEffect, useRef } from 'react';

/**
 * Returns a function that never changes identity but always runs the latest
 * `callback`. Call it from event handlers and effects, not during render.
 *
 * @example
 * ```tsx
 * import { memo, useState } from 'react';
 * import { useEventCallback } from '@koiwu/react-hooklink';
 *
 * const SendButton = memo(function SendButton({ onSend }: { onSend: () => void }) {
 *   return <button onClick={onSend}>Send</button>;
 * });
 *
 * export function Chat() {
 *   const [text, setText] = useState('');
 *   // The same function on every render, so SendButton does not re-render as you type.
 *   const send = useEventCallback(() => alert(text));
 *
 *   return (
 *     <>
 *       <input value={text} onChange={(e) => setText(e.target.value)} />
 *       <SendButton onSend={send} />
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useEventCallback.md
 */
export function useEventCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
): (...args: Args) => Result {
  const latest = useRef(callback);

  useInsertionEffect(() => {
    latest.current = callback;
  }, [callback]);

  return useCallback((...args: Args) => latest.current(...args), []);
}
