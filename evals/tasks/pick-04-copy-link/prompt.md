Create `src/CopyLink.tsx` that exports `CopyLink({ url }: { url: string })`.

It is a button labelled "Copy link". Pressing it copies `url` to the clipboard; the button then reads "Copied" for two seconds and goes back to "Copy link". If copying fails, it reads "Could not copy".

HookLink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
