import { useForm } from '@koiwu/react-hooklink';

type Signup = { email: string; password: string };

export function SignupForm({ onSubmit }: { onSubmit: (values: Signup) => void }) {
  const form = useForm<Signup>({
    initialValues: { email: '', password: '' },
    fields: {
      email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') },
      password: { validate: (value) => (String(value).length >= 8 ? undefined : 'Use at least 8 characters') },
    },
    onSubmit: (values) => onSubmit(values),
  });

  return (
    <form {...form.formProps}>
      <label>
        Email
        <input type="email" {...form.field('email')} />
      </label>
      <p {...form.errorProps('email')}>{form.errors.email}</p>
      <label>
        Password
        <input type="password" {...form.field('password')} />
      </label>
      <p {...form.errorProps('password')}>{form.errors.password}</p>
      <button type="submit">Create account</button>
    </form>
  );
}
