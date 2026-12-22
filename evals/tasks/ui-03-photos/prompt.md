Create `src/PhotoUpload.tsx` that exports `PhotoUpload({ onSubmit }: { onSubmit: (photos: File[]) => void })`.

It is a form with a "Photos" field where the person can choose files with a button or drop them. It takes images only, at most 3 files, each at most 2 MB; files that do not fit are turned away with a message. Chosen files are listed, each with a button to remove it, and choosing more adds to the list. An "Upload" submit button calls `onSubmit` with the chosen files. Use the Hooklink UI components, styled with the package's stylesheet.

Hooklink is installed: `@koiwu/react-hooklink` (hooks) and `@koiwu/react-hooklink-ui` (components). Use them where they have what you need.
