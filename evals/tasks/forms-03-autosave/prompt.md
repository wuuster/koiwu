Create `src/NoteEditor.tsx` that exports `NoteEditor({ save }: { save: (text: string, signal: AbortSignal) => Promise<void> })`.

It has a textarea labelled "Note", starting empty. The note is saved with `save` one second after the person stops typing. Saves never overlap: a change made while a save is running is saved once that save has finished, with the latest text. A "Save now" button saves at once. A polite live region shows "Saving…" during a save, "Saved" after one, and "Not saved" when one fails.

Hooklink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
