Create `src/FormatToolbar.tsx` that exports `FormatToolbar({ onCommand }: { onCommand: (command: 'bold' | 'italic' | 'underline' | 'strike') => void })`.

It is a toolbar (`role="toolbar"`, named "Formatting") with four buttons: Bold, Italic, Underline and Strike. Pressing one calls `onCommand` with its name in lower case. The toolbar is a single Tab stop: only one button is in the Tab order at a time. Left and Right arrows move focus between the buttons (wrapping round at the ends), and Home and End jump to the first and last.

Hooklink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
