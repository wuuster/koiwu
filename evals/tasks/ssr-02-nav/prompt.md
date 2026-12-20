Create `src/Nav.tsx` that exports `Nav()`.

On screens at least 768 px wide it shows the links Home (`/`), Pricing (`/pricing`) and Docs (`/docs`) in a row. On narrower screens it shows a "Menu" button that shows and hides the same links. The app is rendered on the server first, where there is no `window`: `renderToString(<Nav />)` must work there and render the narrow layout, with the "Menu" button.

HookLink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
