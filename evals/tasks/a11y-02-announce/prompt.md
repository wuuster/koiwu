Create `src/ResultsFilter.tsx` that exports `ResultsFilter({ items }: { items: string[] })`.

It has a text input labelled "Filter" and, under it, the list of `items` that contain the typed text (ignoring case). Each time the list changes because of typing, screen readers must be told how many results there are, without moving focus: "3 results", "1 result" or "No results".

Hooklink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
