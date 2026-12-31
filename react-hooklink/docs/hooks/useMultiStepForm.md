<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useMultiStepForm

The position in a form with steps, with a check before a step is left. `next()` runs `validateStep` and moves on only if it says yes; a check that throws counts as no. `goTo` backwards is immediate, and forwards it checks every step on the way, in order, and stops at the first that says no. Going back (or `goTo` an earlier step) while a check is running ends that check: its answer is ignored, so a late "yes" cannot move you forward again, and a new `next()` is not held up by it.

```tsx
import { useForm, useMultiStepForm } from '@koiwu/react-hooklink';

const steps = ['account', 'payment', 'review'] as const;
const fieldsOf = { account: ['email'], payment: ['card'], review: [] } as const;

export function Checkout() {
  const form = useForm({ initialValues: { email: '', card: '' } });
  const wizard = useMultiStepForm(steps, {
    validateStep: (step) => form.validate([...fieldsOf[step]]),
  });

  return (
    <form {...form.formProps}>
      <p>
        Step {wizard.index + 1} of {wizard.count}
      </p>
      {wizard.step === 'account' && <input aria-label="Email" {...form.field('email')} />}
      {wizard.step === 'payment' && <input aria-label="Card" {...form.field('card')} />}
      <button type="button" onClick={wizard.back} disabled={wizard.isFirst}>
        Back
      </button>
      {wizard.isLast ? (
        <button>Place order</button>
      ) : (
        <button type="button" onClick={() => void wizard.next()} disabled={wizard.checking}>
          Next
        </button>
      )}
    </form>
  );
}
```

The form's values stay in `useForm`, so going back keeps what was typed. `completed` lists the steps that passed.

Read [Forms hooks](../forms.md#forms) first: it holds what every hook in this group shares.

Every prop and return value: [api.md](../api.md).
