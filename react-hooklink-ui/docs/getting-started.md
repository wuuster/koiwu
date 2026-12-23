<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Getting started

Accessible form components for React, made to work with the form hooks in
[`@koiwu/react-hooklink`](https://www.npmjs.com/package/@koiwu/react-hooklink), and a data table for big files that
uses [`@koiwu/react-hooklink-data`](../../react-hooklink-data/AGENTS.md). Plain HTML elements, one stylesheet you can
override, no dependencies besides React and the hooks packages.

Live examples and API reference: https://hooklink.github.io/

- **The right elements.** Labels are `<label>`, groups are `<fieldset>`, a switch is an `<input role="switch">`,
  and a multi-state switch is a set of radio buttons. Names, descriptions and errors are tied to the control by
  `id`, so a screen reader reads them with it.
- **Styled by a stylesheet you can change.** Every part has a `data-hl-part` attribute, every state a `data-*`
  attribute, and every colour and size is a CSS variable. The stylesheet is in `@layer hooklink` with
  zero specificity, so your own CSS wins without `!important`.
- **Works with or without a form.** Pass `form` and `name` and the component reads, writes and validates that
  field. Leave them out and it is an ordinary controlled or uncontrolled input.
- **Server rendering safe.** Nothing touches `window` during render. No component sets an inline `style`, so a strict
  Content-Security-Policy is fine.

Built toward WCAG 2.2 AA. It is tested with axe (including colour contrast and target size) in Chromium, Firefox
and WebKit, in light and dark. That is not a conformance claim: automated checks find only some problems, and
your page decides the rest. See [Accessibility](accessibility.md#accessibility).

## Install

```bash
npm install @koiwu/react-hooklink-ui @koiwu/react-hooklink
```

Import only what you use. Hooklink is ES modules and only its CSS files are side effects, so bundlers drop the rest.

For AI features (questions about data, streamed text for screen readers, tool approval) see `@koiwu/react-hooklink-ai`; `npx -p @koiwu/react-hooklink-ai hooklink-mcp` serves these docs over MCP.

React 18 or 19. ES modules only.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';

export function SignUp() {
  const form = useForm({
    initialValues: { email: '' },
    fields: { email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') } },
    onSubmit: (values) => console.log(values),
  });
  return (
    <form {...form.formProps}>
      <TextField form={form} name="email" label="Email" type="email" autoComplete="email" required />
      <SubmitButton form={form}>Sign up</SubmitButton>
    </form>
  );
}
```

`name` is checked against your form's values by TypeScript: `name="emial"` is a compile error, and nested
paths such as `"address.street"` and `"items.0.sku"` work.

### With a coding agent

If a coding agent works in your app, add this line to your app's own `AGENTS.md` (or `CLAUDE.md`), so it reads Hooklink's docs before it uses the packages:

```markdown
This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui`, `@koiwu/react-hooklink-data` or `@koiwu/react-hooklink-ai`, read the `AGENTS.md` in that package (`node_modules/@koiwu/<package>/AGENTS.md`).
```

In the 1.3 evals, Claude Code with this line opened the docs more often and spent 12 to 15% less per task than without the docs. With the bundled docs alone, the saving was within noise. The numbers are in [the 1.3 eval results](https://github.com/wuuster/koiwu/blob/master/evals/history/1.3.md).
