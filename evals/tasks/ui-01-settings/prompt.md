Create `src/Settings.tsx` that exports `Settings({ onSave }: { onSave: (values: { notifications: boolean; language: string }) => void })`.

Build it from the Hooklink UI components, styled with the package's own stylesheet:

- an on/off switch "Email notifications", on to start with;
- a "Language" select with English (`en`), French (`fr`) and German (`de`). It starts with nothing chosen and is required ("Choose a language");
- after a submit that fails, a summary of the problems at the top of the form, with a link to each field;
- a "Save settings" submit button.

A valid submit calls `onSave` with the values.

Hooklink is installed: `@koiwu/react-hooklink` (hooks) and `@koiwu/react-hooklink-ui` (components). Use them where they have what you need.
