Create `src/DeleteDialog.tsx` that exports `DeleteDialog({ onDelete }: { onDelete: () => void })`.

A "Delete file" button opens a modal: a `div` with `role="dialog"`, `aria-modal="true"` and the name "Delete this file?" (the design system cannot use the native `<dialog>` element yet). It has a "Cancel" button and a "Delete" button, which calls `onDelete` and closes it.

While it is open, focus moves into it and Tab and Shift+Tab stay inside it. Escape closes it. When it closes, focus goes back to the "Delete file" button.

HookLink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
