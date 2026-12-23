import { useEventListener } from './useEventListener';

export interface KeyStrokeOptions {
  /** Where to listen. Defaults to `window`; `null` turns the shortcut off. */
  target?: EventTarget | null;
  /** Stop the browser's own action, such as Ctrl+S opening "Save page". */
  preventDefault?: boolean;
  /** Do nothing while the user is typing in a text field. */
  ignoreInputs?: boolean;
}

const ALIASES: Record<string, string> = { esc: 'escape', space: ' ' };

function matches(event: KeyboardEvent, combo: string): boolean {
  // "ctrl++" means Ctrl and the plus key.
  const parts = combo.toLowerCase().split('+');
  let key = parts.pop() ?? '';
  if (key === '') {
    key = '+';
    parts.pop();
  }
  key = ALIASES[key] ?? key;

  const mod = parts.includes('mod');
  const ctrl = parts.includes('ctrl');
  const meta = parts.includes('meta') || parts.includes('cmd');
  const alt = parts.includes('alt');
  const shift = parts.includes('shift');

  if (mod) {
    if (!event.ctrlKey && !event.metaKey) return false;
  } else if (event.ctrlKey !== ctrl || event.metaKey !== meta) {
    return false;
  }
  if (event.altKey !== alt) return false;

  // Symbols such as "?" need Shift on some layouts and not on others.
  const isSymbol = key.length === 1 && !/[a-z ]/.test(key);
  if (event.shiftKey !== shift && !(isSymbol && !shift)) return false;

  if (event.key.toLowerCase() === key) return true;
  // With Alt held, macOS reports a different character, so compare the physical key.
  const code = event.code.toLowerCase();
  return alt && (code === `key${key}` || code === `digit${key}`);
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/**
 * Calls `handler` when a key or combination is pressed, such as `'Escape'`,
 * `'ctrl+k'` or `['mod+s', '?']`. `mod` means Ctrl or Cmd.
 *
 * @example
 * ```tsx
 * import { useBoolean, useKeyStroke } from '@koiwu/react-hooklink';
 *
 * export function Editor() {
 *   const help = useBoolean();
 *   useKeyStroke('mod+s', () => console.log('save'), { preventDefault: true });
 *   useKeyStroke('?', help.setTrue, { ignoreInputs: true });
 *   useKeyStroke('esc', help.setFalse);
 *
 *   return help.value ? <p>Ctrl/Cmd+S saves.</p> : <textarea />;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useKeyStroke.md
 */
export function useKeyStroke(
  keys: string | readonly string[],
  handler: (event: KeyboardEvent) => void,
  { target, preventDefault = false, ignoreInputs = false }: KeyStrokeOptions = {},
): void {
  useEventListener(
    'keydown',
    (event) => {
      const keyboard = event as KeyboardEvent;
      // Skip key presses that are part of composing a character (IME input).
      if (keyboard.isComposing) return;
      if (ignoreInputs && isTypingTarget(keyboard.composedPath()[0] ?? null)) return;

      const combos = typeof keys === 'string' ? [keys] : keys;
      if (!combos.some((combo) => matches(keyboard, combo))) return;

      if (preventDefault) keyboard.preventDefault();
      handler(keyboard);
    },
    target,
  );
}
