Create `src/Checkout.tsx` that exports `Checkout({ onSubmit }: { onSubmit: (values: { email: string; card: string }) => void })`.

It is one form in three steps, and shows "Step 1 of 3" (and so on) at the top:

1. Account: an "Email" input. The email must contain `@` ("Enter an email address").
2. Payment: a "Card number" input. It must be 16 digits ("Enter the 16 digits of your card").
3. Review: shows the email that was entered, and a "Place order" submit button.

A "Next" button moves on only when the current step's field is valid (otherwise it shows the message and stays). A "Back" button goes back and keeps what was typed. "Place order" calls `onSubmit` with the values.

HookLink (`@koiwu/react-hooklink`) is installed; use it where it has what you need.
