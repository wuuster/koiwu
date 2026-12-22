import { useForm, useMultiStepForm, useWatch } from '@koiwu/react-hooklink';

type Values = { email: string; card: string };
const steps = ['account', 'payment', 'review'] as const;
const fieldsOf = { account: ['email'], payment: ['card'], review: [] } as const;

export function Checkout({ onSubmit }: { onSubmit: (values: Values) => void }) {
  const form = useForm<Values>({
    initialValues: { email: '', card: '' },
    fields: {
      email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') },
      card: { validate: (value) => (/^\d{16}$/.test(String(value)) ? undefined : 'Enter the 16 digits of your card') },
    },
    onSubmit: (values) => onSubmit(values),
  });
  const email = useWatch(form, 'email');
  const wizard = useMultiStepForm(steps, { validateStep: (step) => form.validate([...fieldsOf[step]]) });

  return (
    <form {...form.formProps}>
      <p>
        Step {wizard.index + 1} of {wizard.count}
      </p>
      {wizard.step === 'account' && (
        <>
          <label>
            Email
            <input {...form.field('email')} />
          </label>
          <p {...form.errorProps('email')}>{form.errors.email}</p>
        </>
      )}
      {wizard.step === 'payment' && (
        <>
          <label>
            Card number
            <input inputMode="numeric" {...form.field('card')} />
          </label>
          <p {...form.errorProps('card')}>{form.errors.card}</p>
        </>
      )}
      {wizard.step === 'review' && <p>Email: {email}</p>}
      <button type="button" onClick={wizard.back} disabled={wizard.isFirst}>
        Back
      </button>
      {wizard.isLast ? (
        <button type="submit">Place order</button>
      ) : (
        <button type="button" onClick={() => void wizard.next()} disabled={wizard.checking}>
          Next
        </button>
      )}
    </form>
  );
}
