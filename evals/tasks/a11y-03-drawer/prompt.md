Create `src/FilterDrawer.tsx` that exports `FilterDrawer()`.

A "Filters" button opens a side panel: an element with `role="dialog"`, `aria-modal="true"` and the name "Filters", holding a "Close" button. While the panel is open, the page behind it must not scroll, and everything outside the panel must be unreachable by keyboard, pointer and screen reader (other components rendered next to `FilterDrawer` included). Closing the panel undoes both.

HookLink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
