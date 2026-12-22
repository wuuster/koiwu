Create `src/UsernameField.tsx` that exports `UsernameField({ isTaken }: { isTaken: (name: string, signal: AbortSignal) => Promise<boolean> })`.

It has an input labelled "Username" and, under it, one message:

- "Use at least 3 characters" straight away while the name is shorter than 3 characters (but nothing while it is empty);
- otherwise, once the person has stopped typing for 300 ms, ask `isTaken` and show "That name is taken" or "Available", with "Checking…" while waiting.

An answer for an older name must never be shown for a newer one.

HookLink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
