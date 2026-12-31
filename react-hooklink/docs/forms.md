<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Form hooks

Hooks for forms with no components attached: you keep your own markup. They keep their state outside React, so typing in one field renders only the component that reads that field, however large the form.

- Fields are addressed by path, such as `'address.city'` or `'payments.0.amount'`. Paths and values are typed from your initial values. A path that is empty, too long or too deep, or that names `__proto__`, `constructor` or `prototype`, throws a `FormPathError` instead of writing anywhere.
- Checks run when a field loses focus, then on every change while it shows a message (`validateOn: 'blur'`, the default). `'change'` checks as people type, and `'submit'` only on submit. When a press on something else takes the focus away, the check waits until the pointer is released, so that the message cannot move the button being clicked and lose the click.
- A schema can be anything that follows [Standard Schema](https://standardschema.dev): Zod, Valibot and ArkType need no adapter. Fields hold the schema's input type, and `onSubmit` receives its output type. A check that throws or rejects counts as a failure, never as a pass.
- Messages are kept for you to show. Nothing is rendered for you, and nothing about a value or a message is sent to the inspector.
