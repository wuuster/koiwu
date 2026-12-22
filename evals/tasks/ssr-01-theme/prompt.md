Create `src/useTheme.ts` that exports a hook `useTheme(): { theme: 'light' | 'dark'; setTheme: (theme: 'light' | 'dark') => void }`, and `src/ThemeLabel.tsx` that exports `ThemeLabel()`, which renders `<p>Theme: {theme}</p>` and a button "Use dark".

The theme is what the person chose (saved in `localStorage` under `theme`) or, until they choose, the system's colour scheme (`prefers-color-scheme`). The app is rendered on the server first, where there is no `window`: `renderToString(<ThemeLabel />)` must work there and show "Theme: light".

Hooklink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
