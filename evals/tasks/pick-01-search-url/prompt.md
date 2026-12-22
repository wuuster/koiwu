Create `src/SearchBox.tsx` that exports `SearchBox({ onSearch }: { onSearch: (query: string) => void })`.

It shows a text input labelled "Search". Once the person stops typing for 300 ms, the query is put in the page's URL as the `q` query parameter (so the search can be shared as a link) and `onSearch` is called with it. When the page opens with `?q=...`, the input starts with that text.

HookLink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
