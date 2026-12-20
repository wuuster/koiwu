Create `src/LivePrice.tsx` that exports `LivePrice({ load }: { load: () => void })`.

It calls `load` every 5 seconds, but only while the browser tab is visible: while the tab is hidden it pauses, and it carries on when the tab is shown again. It renders nothing.

HookLink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
