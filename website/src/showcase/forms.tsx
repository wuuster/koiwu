import { type CSSProperties, useEffect, useState } from 'react';
import { useForm, useInterval, useMultiStepForm, useWatch } from '@koiwu/react-hooklink';
import {
  Checkbox,
  CheckboxGroup,
  Combobox,
  CurrencyField,
  DateField,
  ErrorSummary,
  Field,
  FileDrop,
  NumberField,
  PasswordField,
  Pagination,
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
  type ComboboxOption,
} from '@koiwu/react-hooklink-ui/forms';
import { Lab } from './Lab';

// #region signup
function SignUp() {
  const [done, setDone] = useState('');
  const form = useForm({
    initialValues: { name: '', email: '', password: '', plan: '', terms: false },
    fields: {
      name: { validate: (value) => (String(value).trim() ? undefined : 'Enter your name') },
      email: { validate: (value) => (/^\S+@\S+\.\S+$/.test(String(value)) ? undefined : 'Enter an email address like you@example.com') },
      password: { validate: (value) => (String(value).length >= 8 ? undefined : 'Use at least 8 characters') },
      plan: { validate: (value) => (value ? undefined : 'Choose a plan') },
      terms: { validate: (value) => (value ? undefined : 'Accept the terms to continue') },
    },
    onSubmit: async (values) => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      setDone(`Welcome, ${values.name}. Your ${values.plan} plan is ready.`);
    },
  });

  return (
    <form {...form.formProps} className="stack">
      <ErrorSummary form={form} headingLevel={3} title="Fix these to continue" labels={{ terms: 'Terms' }} />
      <TextField form={form} name="name" label="Full name" autoComplete="name" required />
      <TextField form={form} name="email" type="email" label="Email" hint="We only write about your account." autoComplete="email" required />
      <PasswordField form={form} name="password" label="Password" hint="8 characters or more." autoComplete="new-password" required />
      <Select
        form={form}
        name="plan"
        label="Plan"
        placeholder="Choose a plan"
        options={[
          { value: 'free', label: 'Free' },
          { value: 'team', label: 'Team, $12 a month' },
          { value: 'business', label: 'Business, $40 a month' },
        ]}
        required
      />
      <Checkbox form={form} name="terms" label="I accept the terms of use" />
      <SubmitButton form={form}>{form.submitting ? 'Creating account…' : 'Create account'}</SubmitButton>
      <p role="status">{done}</p>
    </form>
  );
}
// #endregion

// #region text
function TextFields() {
  const [bio, setBio] = useState('');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState('');

  return (
    <div className="grid">
      <TextField label="Website" type="url" placeholder="https://example.com" hint="type=url asks phones for a URL keyboard." />
      <TextField label="Phone" type="tel" autoComplete="tel" inputMode="tel" />
      <DateField label="Date of birth" max="2012-12-31" hint="The browser's own picker." />
      <DateField label="Meeting" type="datetime-local" />
      <TextArea
        label="Bio"
        rows={3}
        maxLength={140}
        value={bio}
        onChange={(event) => setBio(event.target.value)}
        hint={`${140 - bio.length} characters left`}
      />
      <div>
        <SearchField label="Search the docs" value={query} onChange={(event) => setQuery(event.target.value)} onSearch={setFound} />
        <p role="status" className="lnote">{found ? `You pressed Enter on “${found}”.` : 'Press Enter to search, Escape to clear.'}</p>
      </div>
    </div>
  );
}
// #endregion

// #region numbers
function Numbers() {
  const [quantity, setQuantity] = useState<number | null>(2);
  const [euros, setEuros] = useState('1234.5');
  const [yen, setYen] = useState('980');
  const [volume, setVolume] = useState(40);

  return (
    <div className="grid">
      <NumberField label="Quantity" value={quantity} onValueChange={(value) => setQuantity(value ?? null)} min={0} max={99} hint="Arrow keys step, Page Up and Down step ten." />
      <CurrencyField label="Price in euros" currency="EUR" locale="fr-FR" decimalSeparator="," value={euros} onValueChange={setEuros} hint="Held as the text “1234.50”, never a float." />
      <CurrencyField label="Price in yen" currency="JPY" locale="ja-JP" value={yen} onValueChange={setYen} hint="Yen has no decimal places." />
      <Slider label="Volume" min={0} max={100} step={5} value={volume} onValueChange={setVolume} formatValue={(value) => `${value}%`} />
      <p role="status" className="lnote wide-note">
        quantity {String(quantity)}, price <code>{euros}</code>, yen <code>{yen}</code>, volume {volume}
      </p>
    </div>
  );
}
// #endregion

// #region choices
function Choices() {
  const form = useForm({
    initialValues: { news: true, dark: false, heating: 'auto', size: 'm', toppings: ['cheese'] as string[], country: 'de' },
  });
  const values = useWatch(form);

  return (
    <div className="grid">
      <Checkbox form={form} name="news" label="Send me the newsletter" hint="A checkbox is for one yes or no." />
      <Switch form={form} name="dark" label="Dark mode" hint="A switch applies as soon as you flip it." />
      <StateSwitch
        form={form}
        name="heating"
        label="Heating"
        hint="Three states: a labelled group of radio buttons."
        options={[
          { value: 'off', label: 'Off' },
          { value: 'auto', label: 'Auto' },
          { value: 'on', label: 'On' },
        ]}
      />
      <RadioGroup
        form={form}
        name="size"
        label="Size"
        options={[
          { value: 's', label: 'Small' },
          { value: 'm', label: 'Medium' },
          { value: 'l', label: 'Large' },
          { value: 'xl', label: 'Extra large', disabled: true },
        ]}
      />
      <CheckboxGroup
        form={form}
        name="toppings"
        label="Toppings"
        options={[
          { value: 'cheese', label: 'Cheese' },
          { value: 'mushroom', label: 'Mushroom' },
          { value: 'olive', label: 'Olives' },
        ]}
      />
      <Select
        form={form}
        name="country"
        label="Country"
        options={[
          { value: 'de', label: 'Germany' },
          { value: 'fr', label: 'France' },
          { value: 'jp', label: 'Japan' },
        ]}
      />
      <p role="status" className="lnote wide-note"><code>{JSON.stringify(values)}</code></p>
    </div>
  );
}
// #endregion

// #region combobox
const countries: ComboboxOption[] = [
  'Argentina', 'Australia', 'Austria', 'Belgium', 'Brazil', 'Canada', 'Chile', 'Denmark', 'Egypt', 'Finland', 'France', 'Germany',
  'Ghana', 'Greece', 'India', 'Ireland', 'Italy', 'Japan', 'Kenya', 'Mexico', 'Nigeria', 'Norway', 'Peru', 'Poland', 'Portugal',
  'Spain', 'Sweden', 'Switzerland', 'Turkey', 'Uruguay',
].map((name) => ({ value: name.toLowerCase(), label: name }));

function Countries() {
  const [country, setCountry] = useState('');
  const [tag, setTag] = useState('');

  return (
    <div className="grid">
      <Combobox
        label="Country"
        options={countries}
        value={country}
        onValueChange={setCountry}
        limit={8}
        hint="Type “ger”, then use the arrow keys. Enter chooses without submitting."
      />
      <Combobox
        label="Tag"
        options={[{ value: 'bug', label: 'bug' }, { value: 'feature', label: 'feature' }, { value: 'docs', label: 'docs' }]}
        value={tag}
        onValueChange={setTag}
        allowCustom
        hint="allowCustom keeps text that is not in the list."
      />
      <p role="status" className="lnote wide-note">country: <code>{country || 'none'}</code>, tag: <code>{tag || 'none'}</code></p>
    </div>
  );
}
// #endregion

// #region files
function Upload() {
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState('');

  return (
    <div className="stack">
      <FileDrop
        label="Receipts"
        hint="Images or PDF, up to 1 MB each, at most 3."
        accept="image/*,.pdf"
        multiple
        maxSize={1_000_000}
        maxFiles={3}
        files={files}
        onFilesChange={setFiles}
        onReject={(rejections) => setMessage(`${rejections.length} file${rejections.length === 1 ? ' was' : 's were'} not added.`)}
      />
      <p role="status" className="lnote">{message || 'Drop files here, or press the button. Nothing is uploaded.'}</p>
    </div>
  );
}
// #endregion

// #region feedback
function Feedback() {
  const [percent, setPercent] = useState(0);
  const [loading, setLoading] = useState(true);
  useInterval(() => setPercent((value) => (value >= 100 ? 0 : value + 4)), 200);
  useEffect(() => {
    const id = setTimeout(() => setLoading(false), 2200);
    return () => clearTimeout(id);
  }, []);

  return (
    <div className="grid">
      <ProgressBar label="Uploading report.pdf" value={percent} />
      <ProgressBar label="Indeterminate work" />
      {loading ? (
        <Skeleton label="Loading profile" lines={3} />
      ) : (
        <p>Loaded. Restart the demo to see the skeleton again.</p>
      )}
      <div className="row">
        <Skeleton shape="circle" label="Loading avatar" />
        <Skeleton shape="rect" label="Loading chart" />
      </div>
    </div>
  );
}
// #endregion

// #region navigation
function Navigation() {
  const [page, setPage] = useState(7);
  const [step, setStep] = useState(1);
  const steps = [
    { label: 'Account', description: 'Your details' },
    { label: 'Payment', description: 'Card or invoice' },
    { label: 'Review' },
    { label: 'Done' },
  ];

  return (
    <div className="stack">
      <Pagination page={page} pageCount={42} onPageChange={setPage} />
      <p role="status" className="lnote">Page {page} of 42</p>
      <Steps steps={steps} current={step} onStepChange={setStep} />
      <div className="row">
        <button disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        <button disabled={step === steps.length - 1} onClick={() => setStep(step + 1)}>Next</button>
        <Tooltip content="Tooltips open on hover and on focus, and Escape closes them." placement="top">
          {(trigger) => <button {...trigger}>What is this?</button>}
        </Tooltip>
      </div>
    </div>
  );
}
// #endregion

// #region wizard
const stepNames = ['account', 'plan', 'review'] as const;
const fieldsOfStep = { account: ['email'], plan: ['plan'], review: [] } as const;

function Wizard() {
  const [sent, setSent] = useState(false);
  const form = useForm({
    initialValues: { email: '', plan: 'team' },
    fields: { email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') } },
    onSubmit: async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      setSent(true);
    },
  });
  const wizard = useMultiStepForm(stepNames, { validateStep: (step) => form.validate([...fieldsOfStep[step]]) });
  const values = useWatch(form);

  if (sent) return <p role="status">Thank you. Your {values.plan} plan is on its way to {values.email}.</p>;

  return (
    <form {...form.formProps} className="stack">
      <Steps
        steps={[{ label: 'Account' }, { label: 'Plan' }, { label: 'Review' }]}
        current={wizard.index}
        onStepChange={(index) => void wizard.goTo(stepNames[index]!)}
      />
      {wizard.step === 'account' && <TextField form={form} name="email" type="email" label="Email" required />}
      {wizard.step === 'plan' && (
        <RadioGroup
          form={form}
          name="plan"
          label="Plan"
          options={[
            { value: 'team', label: 'Team' },
            { value: 'business', label: 'Business' },
          ]}
        />
      )}
      {wizard.step === 'review' && <p>Send <b>{values.plan}</b> to <b>{values.email}</b>?</p>}
      <div className="row">
        <button type="button" disabled={wizard.isFirst} onClick={wizard.back}>Back</button>
        {wizard.isLast ? (
          <SubmitButton form={form}>{form.submitting ? 'Sending…' : 'Finish'}</SubmitButton>
        ) : (
          <button type="button" disabled={wizard.checking} onClick={() => void wizard.next()}>Next</button>
        )}
      </div>
    </form>
  );
}
// #endregion

// #region custom-field
const swatches = [
  { value: '#b49aff', name: 'Violet' },
  { value: '#5ce6bb', name: 'Mint' },
  { value: '#ffb347', name: 'Amber' },
];

function Swatches() {
  const [colour, setColour] = useState('#b49aff');

  // Field gives a label, hint, error and the ids that connect them; the control inside is yours.
  return (
    <Field label="Brand colour" hint="Field wires the label, hint and error to any control you draw." kind="radiogroup">
      {(control) => (
        <div className="row" role="radiogroup" aria-labelledby={control.id + '-label'} id={control.id}>
          {swatches.map((swatch) => (
            <button
              key={swatch.value}
              type="button"
              role="radio"
              aria-checked={colour === swatch.value}
              aria-label={swatch.name}
              className="swatch"
              style={{ background: swatch.value }}
              onClick={() => setColour(swatch.value)}
            />
          ))}
        </div>
      )}
    </Field>
  );
}
// #endregion

// #region theming
const accents = [
  { value: '#8ab4ff', label: 'Blue' },
  { value: '#b49aff', label: 'Violet' },
  { value: '#5ce6bb', label: 'Mint' },
  { value: '#ffb347', label: 'Amber' },
];

function Theming() {
  const [accent, setAccent] = useState('#b49aff');
  const [radius, setRadius] = useState(8);

  // Every part reads CSS custom properties, so a theme is a few variables on any wrapper.
  return (
    <div className="stack" style={{ '--hl-color-accent': accent, '--hl-color-on-accent': '#18102d', '--hl-color-focus': accent, '--hl-radius': `${radius}px` } as CSSProperties}>
      <Select label="Accent" options={accents} value={accent} onChange={(event) => setAccent(event.target.value)} />
      <Slider label="Corner radius" min={0} max={24} value={radius} onValueChange={setRadius} formatValue={(value) => `${value}px`} />
      <div className="row">
        <Checkbox label="A checkbox" defaultChecked />
        <Switch label="A switch" defaultChecked />
        <button className="primary">A button</button>
      </div>
    </div>
  );
}
// #endregion

export function FormsLab() {
  return (
    <>
      <Lab id="signup" title="A complete form" hint="Press Create account empty. The error summary appears, focus goes to the first problem, and each message is tied to its field.">
        <SignUp />
      </Lab>
      <Lab id="text" title="Text, dates and search" hint="Text-like fields keep the browser's own keyboard and picker. The search field clears on Escape.">
        <TextFields />
      </Lab>
      <Lab id="numbers" title="Numbers, money and sliders" hint="Money is held as a decimal string. Try 1.234,56 in euros, and the arrow keys in the quantity.">
        <Numbers />
      </Lab>
      <Lab id="choices" title="Choices" hint="One checkbox, one switch, a three-state switch, radios, a checkbox group and a select, all bound to one form. The values update as you click.">
        <Choices />
      </Lab>
      <Lab id="combobox" title="Combobox" hint="Follows the ARIA combobox pattern. The number of results is announced to screen readers.">
        <Countries />
      </Lab>
      <Lab id="files" title="File drop" hint="Drag files from your desktop or press the button. Wrong types and sizes are refused with a message.">
        <Upload />
      </Lab>
      <Lab id="feedback" title="Progress and loading" hint="A progress bar with a name and a value, an indeterminate one, and skeletons that announce themselves.">
        <Feedback />
      </Lab>
      <Lab id="navigation" title="Pagination, steps and tooltips" hint="Page links collapse with a gap, steps are a list with the current one marked, and the tooltip opens on focus too.">
        <Navigation />
      </Lab>
      <Lab id="wizard" title="A multi-step form" hint="Next checks only the current step. Go back and what you typed is still there.">
        <Wizard />
      </Lab>
      <Lab id="custom-field" title="Your own control inside a Field" hint="Field is the part under every component: use it to give a custom control the same label, hint and error wiring.">
        <Swatches />
      </Lab>
      <Lab id="theming" title="Theming with variables" hint="Change the accent and the corner radius. No stylesheet is edited: three custom properties are set on a wrapper.">
        <Theming />
      </Lab>
    </>
  );
}
