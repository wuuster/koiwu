import { useState } from 'react';
import {
  FormPathError,
  useAutoSave,
  useDirtyState,
  useField,
  useFieldArray,
  useForm,
  useFormState,
  useMultiStepForm,
  useValidation,
  useWatch,
  type Form,
} from '@koiwu/react-hooklink';
import { Card } from '../Card';

// #region useForm
function FormDemo() {
  const [sent, setSent] = useState('');
  const form = useForm({
    initialValues: { email: '', agree: false },
    fields: {
      email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') },
      agree: { validate: (value) => (value ? undefined : 'Tick the box to continue') },
    },
    onSubmit: async (values) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      setSent(`Signed up ${values.email}`);
    },
  });

  return (
    <Card name="useForm" hint="Leave the email empty and press Sign up: the first invalid field gets focus.">
      <form {...form.formProps}>
        <div className="row">
          <label>
            Email <input type="email" {...form.field('email')} />
          </label>
        </div>
        <p className="error" {...form.errorProps('email')}>{form.errors.email}</p>
        <div className="row">
          <label>
            <input type="checkbox" {...form.field('agree', { type: 'checkbox' })} />I agree
          </label>
        </div>
        <p className="error" {...form.errorProps('agree')}>{form.errors.agree}</p>
        <div className="row">
          <button disabled={form.submitting}>{form.submitting ? 'Sending…' : 'Sign up'}</button>
        </div>
        <p role="status">{sent}</p>
      </form>
    </Card>
  );
}
// #endregion

// #region useField
function TextInput({ form, name, label }: { form: Form<{ name: string; city: string }>; name: 'name' | 'city'; label: string }) {
  const field = useField(form, name);

  return (
    <div className="row">
      <label>
        {label} <input {...field.props} />
      </label>
      <small>
        {field.touched ? 'touched' : 'untouched'}, {field.dirty ? 'changed' : 'unchanged'}
      </small>
      <span className="error" {...field.errorProps}>{field.error}</span>
    </div>
  );
}

function FieldDemo() {
  const form = useForm({
    initialValues: { name: '', city: '' },
    fields: { name: { validate: (value) => (String(value).trim() ? undefined : 'Name is required') } },
  });

  return (
    <Card name="useField" hint="Each input is its own small component, so typing in one renders only that one.">
      <form {...form.formProps}>
        <TextInput form={form} name="name" label="Name" />
        <TextInput form={form} name="city" label="City" />
      </form>
    </Card>
  );
}
// #endregion

// #region useFieldArray
function FieldArrayDemo() {
  const form = useForm({ initialValues: { payments: [{ amount: '20' }] } });
  const payments = useFieldArray(form, 'payments');

  return (
    <Card name="useFieldArray" hint="Add a few payments, then remove the first: each row keeps its own text.">
      <form {...form.formProps}>
        {payments.items.map((item) => (
          <div className="row" key={item.key}>
            <input aria-label={`Payment ${item.index + 1}`} {...form.field(`payments.${item.index}.amount`)} />
            <button type="button" onClick={() => payments.remove(item.index)}>
              Remove payment {item.index + 1}
            </button>
          </div>
        ))}
        <div className="row">
          <button type="button" onClick={() => payments.append({ amount: '' })}>
            Add a payment
          </button>
        </div>
      </form>
    </Card>
  );
}
// #endregion

// #region useWatch
function WatchDemo() {
  const form = useForm({ initialValues: { name: '' } });
  const name = useWatch(form, 'name');

  return (
    <Card name="useWatch" hint="Type a name: only the greeting follows it.">
      <div className="row">
        <label>
          Name <input {...form.field('name')} />
        </label>
      </div>
      <p aria-live="polite">{name ? `Hello, ${name}` : 'Type your name'}</p>
    </Card>
  );
}
// #endregion

// #region useFormState
function SubmitStatus({ form }: { form: Form<{ email: string }> }) {
  const { submitting, errors } = useFormState(form);
  const count = Object.keys(errors).length;

  return <p aria-live="polite">{submitting ? 'Sending…' : count > 0 ? `${count} problem to fix` : 'Nothing to fix yet'}</p>;
}

function FormStateDemo() {
  const form = useForm({
    initialValues: { email: '' },
    fields: { email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') } },
    onSubmit: async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    },
  });

  return (
    <Card name="useFormState" hint="Press Send with the field empty: the status line is its own component and does not render as you type.">
      <form {...form.formProps}>
        <div className="row">
          <label>
            Email <input type="email" {...form.field('email')} />
          </label>
          <button>Send</button>
        </div>
        <SubmitStatus form={form} />
      </form>
    </Card>
  );
}
// #endregion

// #region useValidation
const taken = ['ada', 'grace', 'linus'];

function ValidationDemo() {
  const [name, setName] = useState('');
  const { error, validating, valid } = useValidation(name, {
    validate: (value) => (value.length < 3 ? 'Use at least 3 characters' : undefined),
    validateAsync: async (value) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return taken.includes(value.toLowerCase()) ? 'That name is taken' : undefined;
    },
  });

  return (
    <Card name="useValidation" hint="Try “ada” (taken), then something new. The check waits until you stop typing.">
      <div className="row">
        <label>
          Username <input value={name} onChange={(event) => setName(event.target.value)} aria-invalid={error ? true : undefined} />
        </label>
      </div>
      <p aria-live="polite" className={error ? 'error' : undefined}>
        {validating ? 'Checking…' : error ?? (valid ? 'Available' : '')}
      </p>
    </Card>
  );
}
// #endregion

// #region useDirtyState
function DirtyStateDemo() {
  const [text, setText] = useState('');
  const { dirty, markClean } = useDirtyState(text);

  async function save() {
    const sent = text;
    await new Promise((resolve) => setTimeout(resolve, 500));
    markClean(sent);
  }

  return (
    <Card name="useDirtyState" hint="Type, then Save. Anything typed while it saves stays unsaved.">
      <div className="row">
        <label>
          Notes <textarea value={text} onChange={(event) => setText(event.target.value)} />
        </label>
      </div>
      <div className="row">
        <button onClick={() => void save()} disabled={!dirty}>
          Save
        </button>
        <small>{dirty ? 'Unsaved changes' : 'All changes saved'}</small>
      </div>
    </Card>
  );
}
// #endregion

// #region useAutoSave
function AutoSaveDemo() {
  const [text, setText] = useState('');
  const { status, flush } = useAutoSave(
    text,
    async () => {
      await new Promise((resolve) => setTimeout(resolve, 700));
    },
    { delay: 800 },
  );

  return (
    <Card name="useAutoSave" hint="Type and stop: it saves a moment later. “Save now” does not wait.">
      <div className="row">
        <label>
          Draft <textarea value={text} onChange={(event) => setText(event.target.value)} />
        </label>
      </div>
      <p aria-live="polite">{status === 'saving' ? 'Saving…' : status === 'waiting' ? 'Changes waiting' : status === 'saved' ? 'Saved' : status === 'error' ? 'Not saved' : ''}</p>
      <div className="row">
        <button onClick={() => void flush()}>Save now</button>
      </div>
    </Card>
  );
}
// #endregion

// #region useMultiStepForm
const steps = ['account', 'payment', 'review'] as const;
const fieldsOf = { account: ['email'], payment: ['card'], review: [] } as const;

function MultiStepDemo() {
  const form = useForm({
    initialValues: { email: '', card: '' },
    fields: {
      email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') },
      card: { validate: (value) => (String(value).length >= 4 ? undefined : 'Enter at least 4 digits') },
    },
    onSubmit: async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    },
  });
  const wizard = useMultiStepForm(steps, {
    validateStep: (step) => form.validate([...fieldsOf[step]]),
  });

  return (
    <Card name="useMultiStepForm" hint="Press Next on an empty step: it stays put. Go back and what you typed is still there.">
      <form {...form.formProps}>
        <p aria-live="polite">
          Step {wizard.index + 1} of {wizard.count}: {wizard.step}
        </p>
        {wizard.step === 'account' && (
          <div className="row">
            <label>
              Email <input type="email" {...form.field('email')} />
            </label>
            <span className="error" {...form.errorProps('email')}>{form.errors.email}</span>
          </div>
        )}
        {wizard.step === 'payment' && (
          <div className="row">
            <label>
              Card <input inputMode="numeric" {...form.field('card')} />
            </label>
            <span className="error" {...form.errorProps('card')}>{form.errors.card}</span>
          </div>
        )}
        {wizard.step === 'review' && <p>Ready to place the order.</p>}
        <div className="row">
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
        </div>
      </form>
    </Card>
  );
}
// #endregion

// #region FormPathError
function PathErrorDemo() {
  const form = useForm({ initialValues: { name: 'Ada' } });
  const [path, setPath] = useState('name');
  let result: string;
  try {
    result = `Read "${String(form.getValue(path as 'name'))}"`;
  } catch (error) {
    result = error instanceof FormPathError ? `Refused: ${error.message}` : 'Something else went wrong';
  }

  return (
    <Card name="FormPathError" hint="Try “__proto__” or an empty path: a form refuses them instead of writing anywhere.">
      <div className="row">
        <label>
          Path <input value={path} onChange={(event) => setPath(event.target.value)} />
        </label>
      </div>
      <p aria-live="polite">{result}</p>
    </Card>
  );
}
// #endregion

export {
  FormDemo,
  FieldDemo,
  FieldArrayDemo,
  WatchDemo,
  FormStateDemo,
  ValidationDemo,
  DirtyStateDemo,
  AutoSaveDemo,
  MultiStepDemo,
  PathErrorDemo,
};
