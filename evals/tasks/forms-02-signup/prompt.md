Create `src/SignupForm.tsx` that exports `SignupForm({ onSubmit }: { onSubmit: (values: { email: string; password: string }) => void })`.

It has an "Email" input and a "Password" input and a "Create account" submit button. The email must contain `@` ("Enter an email address") and the password must be at least 8 characters ("Use at least 8 characters").

A field's message appears once the field loses focus. Messages must be tied to their inputs for screen readers: the input gets `aria-invalid="true"` and an `aria-describedby` pointing at the element with the message. After a submit that fails, focus moves to the first invalid field. A valid submit calls `onSubmit` with the values.

Hooklink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
