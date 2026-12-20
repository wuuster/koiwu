Create `src/ThemeToggle.tsx` that exports `ThemeToggle()`.

It is a button whose text is the current theme, `light` or `dark`, starting at `light`. Pressing it switches the theme. The choice must survive a page reload and follow a change made in another tab, using `localStorage` under the key `theme`.

HookLink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
