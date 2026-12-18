import { useForm } from '@koiwu/react-hooklink';
import { Checkbox, CheckboxGroup, ErrorSummary, PasswordField, RadioGroup, Select, StateSwitch, SubmitButton, Switch, TextArea, TextField } from './index';

// Every component in one form. Used by the server render and accessibility tests, and by the browser tests.
const modes = [
  { value: 'off', label: 'Off' },
  { value: 'auto', label: 'Auto' },
  { value: 'on', label: 'On' },
];
const sizes = [
  { value: 's', label: 'Small' },
  { value: 'm', label: 'Medium' },
];

export type GalleryValues = {
  name: string;
  email: string;
  secret: string;
  note: string;
  country: string;
  agree: boolean;
  alerts: boolean;
  size: string;
  extras: string[];
  mode: string;
};

export function Gallery({ invalid = false }: { invalid?: boolean }) {
  const form = useForm<GalleryValues>({
    initialValues: { name: '', email: '', secret: '', note: '', country: '', agree: false, alerts: true, size: '', extras: ['b'], mode: 'auto' },
    fields: invalid ? { name: { validate: () => 'Enter your name' }, email: { validate: () => 'Enter an email address' } } : {},
    onSubmit: () => {},
  });
  return (
    <form {...form.formProps} aria-label="Gallery">
      <ErrorSummary form={form} labels={{ name: 'Name' }} />
      <TextField form={form} name="name" label="Name" hint="As on your card" required autoComplete="name" />
      <TextField form={form} name="email" label="Email" type="email" autoComplete="email" />
      <PasswordField form={form} name="secret" label="Password" />
      <TextArea form={form} name="note" label="Note" rows={3} />
      <Select form={form} name="country" label="Country" placeholder="Choose a country" options={[{ value: 'fr', label: 'France' }, { value: 'jp', label: 'Japan' }]} />
      <Checkbox form={form} name="agree" label="I agree to the terms" />
      <Switch form={form} name="alerts" label="Send me alerts" hint="You can turn them off any time" />
      <RadioGroup form={form} name="size" label="Size" options={sizes} required />
      <CheckboxGroup form={form} name="extras" label="Extras" options={[{ value: 'a', label: 'Gift wrap' }, { value: 'b', label: 'Priority' }]} />
      <StateSwitch form={form} name="mode" label="Mode" hint="Auto follows the schedule" options={modes} />
      <SubmitButton form={form}>Send</SubmitButton>
    </form>
  );
}
