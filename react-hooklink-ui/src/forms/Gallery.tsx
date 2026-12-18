import { useForm } from '@koiwu/react-hooklink';
import {
  Checkbox,
  CheckboxGroup,
  Combobox,
  CurrencyField,
  DateField,
  ErrorSummary,
  FileDrop,
  NumberField,
  Pagination,
  PasswordField,
  ProgressBar,
  RadioGroup,
  SearchField,
  Select,
  Skeleton,
  Slider,
  StateSwitch,
  Steps,
  SubmitButton,
  Switch,
  TextArea,
  TextField,
  Tooltip,
} from './index';

// Every component in one page. Used by the server render and accessibility tests, and by the browser tests.
const modes = [
  { value: 'off', label: 'Off' },
  { value: 'auto', label: 'Auto' },
  { value: 'on', label: 'On' },
];
const sizes = [
  { value: 's', label: 'Small' },
  { value: 'm', label: 'Medium' },
];
const cities = [
  { value: 'par', label: 'Paris' },
  { value: 'rom', label: 'Rome' },
  { value: 'ber', label: 'Berlin' },
  { value: 'lis', label: 'Lisbon', disabled: true },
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
  query: string;
  quantity: number | undefined;
  amount: string;
  start: string;
  volume: number;
  city: string;
  photos: File[];
};

export function Gallery({ invalid = false }: { invalid?: boolean }) {
  const form = useForm<GalleryValues>({
    initialValues: {
      name: '', email: '', secret: '', note: '', country: '', agree: false, alerts: true, size: '', extras: ['b'], mode: 'auto',
      query: '', quantity: 2, amount: '12.50', start: '', volume: 40, city: '', photos: [],
    },
    fields: invalid ? { name: { validate: () => 'Enter your name' }, email: { validate: () => 'Enter an email address' } } : {},
    onSubmit: () => {},
  });
  return (
    <>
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
        <SearchField form={form} name="query" label="Search the catalogue" />
        <NumberField form={form} name="quantity" label="Quantity" min={1} max={99} />
        <CurrencyField form={form} name="amount" label="Amount" currency="USD" />
        <DateField form={form} name="start" label="Start date" />
        <Slider form={form} name="volume" label="Volume" formatValue={(n) => `${n} percent`} />
        <Combobox form={form} name="city" label="City" options={cities} hint="Type to narrow the list" />
        <FileDrop form={form} name="photos" label="Photos" accept="image/*" multiple hint="PNG or JPG, up to 5 MB each" />
        <SubmitButton form={form}>Send</SubmitButton>
      </form>
      <section aria-label="Display components">
        <ProgressBar label="Uploading" value={42} />
        <ProgressBar label="Preparing" />
        <Skeleton lines={3} label="Loading comments" />
        <Skeleton shape="circle" />
        <Steps steps={[{ label: 'Account' }, { label: 'Payment', description: 'Card or invoice' }, { label: 'Review' }]} current={1} />
        <Pagination page={5} pageCount={20} onPageChange={() => {}} />
        <Tooltip content="Saves the form">
          {(trigger) => (
            <button type="button" {...trigger}>
              Save draft
            </button>
          )}
        </Tooltip>
      </section>
    </>
  );
}
