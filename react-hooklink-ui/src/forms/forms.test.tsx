import { useForm } from '@koiwu/react-hooklink';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Profiler } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  Checkbox,
  CheckboxGroup,
  ErrorSummary,
  Field,
  PasswordField,
  RadioGroup,
  Select,
  StateSwitch,
  SubmitButton,
  Switch,
  TextArea,
  TextField,
} from './index';

const settle = () => act(async () => {});
const text = (value: string) => ({ value, label: value.toUpperCase() });

describe('Field', () => {
  it('ties the label, hint and message to the control', () => {
    render(
      <Field label="Nickname" hint="Shown to others" error="Too short" required>
        {(control) => <input {...control} />}
      </Field>,
    );
    const input = screen.getByLabelText(/Nickname/);
    expect(input).toHaveProperty('required', true);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = input.getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(described).toHaveLength(2);
    expect(document.getElementById(described[0] as string)?.textContent).toBe('Shown to others');
    expect(document.getElementById(described[1] as string)?.textContent).toBe('Too short');
    // The asterisk is for the eye: the input says it is required.
    expect(document.querySelector('[data-hl-part="required"]')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps the message element in the page when there is no message, so one that appears is announced', () => {
    const { rerender } = render(<Field label="A">{(control) => <input {...control} />}</Field>);
    const message = document.querySelector('[data-hl-part="error"]') as HTMLElement;
    expect(message.getAttribute('aria-live')).toBe('polite');
    expect(message.textContent).toBe('');
    expect(screen.getByLabelText('A').hasAttribute('aria-invalid')).toBe(false);
    expect(screen.getByLabelText('A').hasAttribute('aria-describedby')).toBe(false);
    rerender(
      <Field label="A" error="Oops">
        {(control) => <input {...control} />}
      </Field>,
    );
    expect(document.querySelector('[data-hl-part="error"]')).toBe(message); // the same element, now with text
    expect(message.textContent).toBe('Oops');
  });

  it('marks its state with attributes the stylesheet and your own CSS can use', () => {
    render(
      <Field label="A" error="x" disabled required readOnly>
        {(control) => <input {...control} />}
      </Field>,
    );
    const root = document.querySelector('[data-hl="field"]') as HTMLElement;
    for (const state of ['data-invalid', 'data-disabled', 'data-required', 'data-readonly']) expect(root.hasAttribute(state), state).toBe(true);
    expect(root.dataset.hlKind).toBe('control');
  });

  it('takes class names for every part', () => {
    render(
      <Field
        label="A"
        hint="h"
        error="e"
        required
        className="mine"
        classNames={{ root: 'r', label: 'l', required: 'q', control: 'c', hint: 'h1', error: 'e1' }}
      >
        {(control) => <input {...control} />}
      </Field>,
    );
    const root = document.querySelector('[data-hl="field"]') as HTMLElement;
    expect(root.className).toBe('mine r');
    for (const [part, name] of [['label', 'l'], ['required', 'q'], ['control', 'c'], ['hint', 'h1'], ['error', 'e1']] as const) {
      expect(document.querySelector(`[data-hl-part="${part}"]`)?.className, part).toBe(name);
    }
  });

  it('can label a group of controls, as a radiogroup that can be invalid or a fieldset', () => {
    render(
      <>
        <Field label="Size" kind="radiogroup" error="Pick one" required>
          {() => <span>options</span>}
        </Field>
        <Field label="Extras" kind="group" hint="Any" disabled>
          {() => <span>more</span>}
        </Field>
      </>,
    );
    const radiogroup = screen.getByRole('radiogroup', { name: /Size/ });
    expect(radiogroup.getAttribute('aria-invalid')).toBe('true');
    expect(radiogroup.getAttribute('aria-required')).toBe('true');
    expect(radiogroup.getAttribute('aria-describedby')).toBeTruthy();
    const group = screen.getByRole('group', { name: 'Extras' });
    expect(group.tagName).toBe('FIELDSET');
    expect(group).toHaveProperty('disabled', true);
  });
});

describe('TextField', () => {
  it('works without a form, as a plain controlled input', () => {
    const onChange = vi.fn();
    render(<TextField label="Name" value="Ada" onChange={onChange} hint="Your name" />);
    const input = screen.getByLabelText('Name') as HTMLInputElement;
    expect(input.value).toBe('Ada');
    fireEvent.change(input, { target: { value: 'Grace' } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(input.getAttribute('data-hl-part')).toBe('input');
  });

  it('takes the type, passes native props through and shows a message given to it', () => {
    render(<TextField label="Email" type="email" autoComplete="email" error="Not an email" name="email" defaultValue="x" />);
    const input = screen.getByLabelText('Email') as HTMLInputElement;
    expect(input.type).toBe('email');
    expect(input.autocomplete).toBe('email');
    expect(input.name).toBe('email');
    expect(screen.getByText('Not an email')).toBeTruthy();
  });

  it('bound to a form, reads and writes that field, and shows the form’s own message', async () => {
    function Probe() {
      const form = useForm({
        initialValues: { email: '' },
        fields: { email: { validate: (v) => (String(v).includes('@') ? undefined : 'Enter an email address') } },
      });
      return <TextField form={form} name="email" label="Email" />;
    }
    render(<Probe />);
    const input = screen.getByLabelText('Email') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'nope' } });
    expect(input.value).toBe('nope');
    fireEvent.blur(input);
    await settle();
    expect(screen.getByText('Enter an email address')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    // The message is the one the input points at.
    const described = input.getAttribute('aria-describedby') as string;
    expect(document.getElementById(described)?.textContent).toBe('Enter an email address');
    fireEvent.change(input, { target: { value: 'a@b.co' } });
    await settle();
    expect(screen.queryByText('Enter an email address')).toBeNull();
  });

  it('keeps the app’s own handlers working when bound', () => {
    const onChange = vi.fn();
    const onBlur = vi.fn();
    function Probe() {
      const form = useForm({ initialValues: { a: '' } });
      return <TextField form={form} name="a" label="A" onChange={onChange} onBlur={onBlur} />;
    }
    render(<Probe />);
    fireEvent.change(screen.getByLabelText('A'), { target: { value: 'x' } });
    fireEvent.blur(screen.getByLabelText('A'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('renders only the field that changed, among many', () => {
    const updates = new Map<string, number>();
    let formRenders = 0;
    const names = Array.from({ length: 50 }, (_, i) => `f${i}`);
    const initialValues = Object.fromEntries(names.map((name) => [name, ''])) as Record<string, string>;
    function Probe() {
      const form = useForm({ initialValues });
      formRenders++;
      return (
        <form>
          {names.map((name) => (
            <Profiler key={name} id={name} onRender={(id, phase) => phase === 'update' && updates.set(id, (updates.get(id) ?? 0) + 1)}>
              <TextField form={form} name={name} label={name} />
            </Profiler>
          ))}
        </form>
      );
    }
    render(<Probe />);
    updates.clear();
    const before = formRenders;
    fireEvent.change(screen.getByLabelText('f25'), { target: { value: 'x' } });
    expect([...updates.keys()]).toEqual(['f25']);
    expect(formRenders).toBe(before);
  });

  it('refuses a form with no field name', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    function Probe() {
      const form = useForm({ initialValues: { a: '' } });
      // @ts-expect-error a bound component needs the name of a field
      return <TextField form={form} label="A" />;
    }
    expect(() => render(<Probe />)).toThrow(/needs the `name`/);
    log.mockRestore();
  });

  it('takes class names for the input and the other parts', () => {
    render(<TextField label="A" classNames={{ input: 'in', label: 'lb', root: 'rt' }} className="mine" />);
    expect(screen.getByLabelText('A').className).toBe('in');
    expect(document.querySelector('[data-hl="field"]')?.className).toBe('mine rt');
  });
});

describe('PasswordField and TextArea', () => {
  it('shows and hides what was typed, with a button that says whether it is pressed', () => {
    render(<PasswordField label="Password" defaultValue="secret" />);
    const input = screen.getByLabelText('Password') as HTMLInputElement;
    const toggle = screen.getByRole('button', { name: 'Show password' });
    expect(input.type).toBe('password');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    expect(input.type).toBe('text');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(toggle);
    expect(input.type).toBe('password');
  });

  it('names the button as asked, and is bound like the others', async () => {
    function Probe() {
      const form = useForm({ initialValues: { pw: '' }, fields: { pw: { validate: (v) => (String(v).length >= 8 ? undefined : 'Use 8 or more') } } });
      return <PasswordField form={form} name="pw" label="Password" showLabel="Reveal" />;
    }
    render(<Probe />);
    expect(screen.getByRole('button', { name: 'Reveal' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'abc' } });
    fireEvent.blur(screen.getByLabelText('Password'));
    await settle();
    expect(screen.getByText('Use 8 or more')).toBeTruthy();
  });

  it('a text area reads and writes a bound field, and keeps the app’s handlers', async () => {
    const onChange = vi.fn();
    function Probe() {
      const form = useForm({ initialValues: { note: 'hi' }, fields: { note: { validate: (v) => (v ? undefined : 'Write something') } } });
      return <TextArea form={form} name="note" label="Note" rows={3} onChange={onChange} />;
    }
    render(<Probe />);
    const area = screen.getByLabelText('Note') as HTMLTextAreaElement;
    expect(area.value).toBe('hi');
    expect(area.rows).toBe(3);
    fireEvent.change(area, { target: { value: '' } });
    fireEvent.blur(area);
    await settle();
    expect(onChange).toHaveBeenCalled();
    expect(screen.getByText('Write something')).toBeTruthy();
  });
});

describe('Checkbox and Switch', () => {
  it('a checkbox bound to a form holds a boolean', () => {
    let form!: ReturnType<typeof useForm<{ agree: boolean }>>;
    function Probe() {
      form = useForm<{ agree: boolean }>({ initialValues: { agree: false } });
      return <Checkbox form={form} name="agree" label="I agree" hint="Required to continue" />;
    }
    render(<Probe />);
    const box = screen.getByLabelText('I agree') as HTMLInputElement;
    expect(box.checked).toBe(false);
    fireEvent.click(box);
    expect(box.checked).toBe(true);
    expect(form.getValue('agree')).toBe(true);
    expect(box.getAttribute('aria-describedby')).toBeTruthy();
  });

  it('shows the mixed state through the browser’s own indeterminate property', () => {
    const { rerender } = render(<Checkbox label="All" indeterminate checked={false} onChange={() => {}} />);
    const box = screen.getByLabelText('All') as HTMLInputElement;
    expect(box.indeterminate).toBe(true);
    rerender(<Checkbox label="All" checked onChange={() => {}} />);
    expect(box.indeterminate).toBe(false);
  });

  it('a switch is a checkbox with the switch role, a track and a thumb', () => {
    const onChange = vi.fn();
    render(<Switch label="Notifications" onChange={onChange} classNames={{ track: 'tr', thumb: 'th' }} />);
    const toggle = screen.getByRole('switch', { name: 'Notifications' }) as HTMLInputElement;
    expect(toggle.type).toBe('checkbox');
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(toggle.checked).toBe(true);
    const track = document.querySelector('[data-hl-part="track"]') as HTMLElement;
    expect(track.className).toBe('tr');
    expect(track.getAttribute('aria-hidden')).toBe('true');
    expect(track.querySelector('[data-hl-part="thumb"]')?.className).toBe('th');
  });
});

describe('RadioGroup and CheckboxGroup', () => {
  const sizes = [text('s'), text('m'), { value: 'l', label: 'L', disabled: true }];

  it('is a labelled radio group; used without a form it keeps its own selection', () => {
    const onValueChange = vi.fn();
    render(<RadioGroup label="Size" options={sizes} defaultValue="s" onValueChange={onValueChange} name="size" />);
    const group = screen.getByRole('radiogroup', { name: 'Size' });
    const radios = within(group).getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map((radio) => radio.checked)).toEqual([true, false, false]);
    expect(radios.map((radio) => radio.name)).toEqual(['size', 'size', 'size']);
    expect(radios[2]?.disabled).toBe(true);
    fireEvent.click(radios[1] as HTMLInputElement);
    expect(radios.map((radio) => radio.checked)).toEqual([false, true, false]);
    expect(onValueChange).toHaveBeenCalledWith('m');
  });

  it('is controlled when given a value', () => {
    const { rerender } = render(<RadioGroup label="Size" options={sizes} value="m" onValueChange={() => {}} />);
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    fireEvent.click(radios[0] as HTMLInputElement);
    expect(radios[1]?.checked).toBe(true); // the parent has not changed the value
    rerender(<RadioGroup label="Size" options={sizes} value="s" onValueChange={() => {}} />);
    expect(radios[0]?.checked).toBe(true);
  });

  it('bound to a form, holds the chosen value, and a failed submit focuses its first option', async () => {
    let form!: ReturnType<typeof useForm<{ size: string }>>;
    function Probe() {
      form = useForm<{ size: string }>({ initialValues: { size: '' }, fields: { size: { validate: (v) => (v ? undefined : 'Pick a size') } }, onSubmit: () => {} });
      return (
        <form {...form.formProps}>
          <RadioGroup form={form} name="size" label="Size" options={sizes} required />
          <SubmitButton form={form}>Send</SubmitButton>
        </form>
      );
    }
    render(<Probe />);
    await act(async () => void fireEvent.click(screen.getByText('Send')));
    await settle();
    expect(screen.getByText('Pick a size')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[0]);
    expect(screen.getByRole('radiogroup').getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getAllByRole('radio')[1] as HTMLInputElement);
    await settle();
    expect(form.getValue('size')).toBe('m');
    expect(screen.queryByText('Pick a size')).toBeNull();
  });

  it('a checkbox group holds a list of values, unbound and bound', () => {
    const onValueChange = vi.fn();
    const { unmount } = render(<CheckboxGroup label="Extras" options={[text('a'), text('b')]} defaultValue={['a']} onValueChange={onValueChange} />);
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes.map((box) => box.checked)).toEqual([true, false]);
    fireEvent.click(boxes[1] as HTMLInputElement);
    expect(onValueChange).toHaveBeenLastCalledWith(['a', 'b']);
    fireEvent.click(boxes[0] as HTMLInputElement);
    expect(onValueChange).toHaveBeenLastCalledWith(['b']);
    unmount();

    let form!: ReturnType<typeof useForm<{ extras: string[] }>>;
    function Probe() {
      form = useForm<{ extras: string[] }>({ initialValues: { extras: ['b'] } });
      return <CheckboxGroup form={form} name="extras" label="Extras" options={[text('a'), text('b')]} />;
    }
    render(<Probe />);
    fireEvent.click(screen.getAllByRole('checkbox')[0] as HTMLInputElement);
    expect(form.getValue('extras')).toEqual(['b', 'a']);
    expect(screen.getByRole('group', { name: 'Extras' }).tagName).toBe('FIELDSET');
  });
});

describe('StateSwitch', () => {
  const states = (count: number) => Array.from({ length: count }, (_, i) => text(`s${i}`));

  it('is a radio group, because the switch role has only on and off', () => {
    render(<StateSwitch label="Mode" options={states(3)} defaultValue="s1" />);
    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
  });

  it('places its thumb from data-count and data-index, with no inline style', () => {
    render(<StateSwitch label="Mode" options={states(4)} defaultValue="s2" />);
    const track = document.querySelector('[data-hl="state-switch"]') as HTMLElement;
    expect(track.dataset.count).toBe('4');
    expect(track.dataset.index).toBe('2');
    expect(document.querySelector('[style]')).toBeNull();
    fireEvent.click(screen.getAllByRole('radio')[0] as HTMLInputElement);
    expect(track.dataset.index).toBe('0');
  });

  it('has no index while nothing is selected', () => {
    render(<StateSwitch label="Mode" options={states(2)} />);
    expect(document.querySelector('[data-hl="state-switch"]')?.hasAttribute('data-index')).toBe(false);
  });

  it('accepts 2 to 7 states and refuses any other number', () => {
    for (const count of [2, 3, 4, 5, 6, 7]) {
      const { unmount } = render(<StateSwitch label="Mode" options={states(count)} />);
      expect(screen.getAllByRole('radio')).toHaveLength(count);
      unmount();
    }
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<StateSwitch label="Mode" options={states(1)} />)).toThrow(RangeError);
    expect(() => render(<StateSwitch label="Mode" options={states(8)} />)).toThrow(/2 to 7/);
    log.mockRestore();
  });

  it('bound to a form, follows and writes the field, and shows the form’s message', async () => {
    let form!: ReturnType<typeof useForm<{ mode: string }>>;
    function Probe() {
      form = useForm<{ mode: string }>({ initialValues: { mode: 'off' }, fields: { mode: { validate: (v) => (v === 'on' ? 'Not allowed' : undefined) } } });
      return <StateSwitch form={form} name="mode" label="Mode" options={[text('off'), text('auto'), text('on')]} />;
    }
    render(<Probe />);
    const track = document.querySelector('[data-hl="state-switch"]') as HTMLElement;
    expect(track.dataset.index).toBe('0');
    fireEvent.click(screen.getAllByRole('radio')[1] as HTMLInputElement);
    expect(form.getValue('mode')).toBe('auto');
    expect(track.dataset.index).toBe('1');
    fireEvent.click(screen.getAllByRole('radio')[2] as HTMLInputElement);
    fireEvent.blur(screen.getAllByRole('radio')[2] as HTMLInputElement);
    await settle();
    expect(screen.getByText('Not allowed')).toBeTruthy();
  });
});

describe('Select', () => {
  it('has a placeholder option and the options, and reads a bound field', () => {
    let form!: ReturnType<typeof useForm<{ country: string }>>;
    function Probe() {
      form = useForm<{ country: string }>({ initialValues: { country: '' } });
      return <Select form={form} name="country" label="Country" placeholder="Choose a country" options={[text('fr'), text('jp')]} />;
    }
    render(<Probe />);
    const select = screen.getByLabelText('Country') as HTMLSelectElement;
    expect([...select.options].map((option) => option.value)).toEqual(['', 'fr', 'jp']);
    expect(select.options[0]?.textContent).toBe('Choose a country');
    fireEvent.change(select, { target: { value: 'jp' } });
    expect(form.getValue('country')).toBe('jp');
  });

  it('works without a form and without a placeholder', () => {
    const onChange = vi.fn();
    render(<Select label="Pick" options={[text('a'), { value: 'b', label: 'B', disabled: true }, text('c')]} onChange={onChange} defaultValue="a" />);
    const select = screen.getByLabelText('Pick') as HTMLSelectElement;
    expect(select.options).toHaveLength(3);
    expect(select.options[1]?.disabled).toBe(true);
    fireEvent.change(select, { target: { value: 'c' } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('SubmitButton and ErrorSummary', () => {
  it('says it is busy while submitting, does nothing when pressed again, and stays focusable', async () => {
    let finish!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    function Probe() {
      const form = useForm({ initialValues: {}, onSubmit });
      return (
        <form {...form.formProps}>
          <SubmitButton form={form}>Send</SubmitButton>
        </form>
      );
    }
    render(<Probe />);
    const button = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
    expect(button.type).toBe('submit');
    expect(button.hasAttribute('aria-busy')).toBe(false);
    await act(async () => void fireEvent.click(button));
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.disabled).toBe(false);
    await act(async () => void fireEvent.click(button));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(button.hasAttribute('aria-busy')).toBe(false);
  });

  it('lists what needs fixing, each message a link that moves focus to its field', async () => {
    function Probe() {
      const form = useForm({
        initialValues: { email: '', name: '' },
        fields: { email: { validate: () => 'Enter an email address' }, name: { validate: () => 'Enter your name' } },
        onSubmit: () => ({ formError: 'The form has problems' }),
      });
      return (
        <form {...form.formProps}>
          <ErrorSummary form={form} labels={{ email: 'Email' }} title="Fix these" />
          <TextField form={form} name="email" label="Email" />
          <TextField form={form} name="name" label="Name" />
          <SubmitButton form={form}>Send</SubmitButton>
        </form>
      );
    }
    render(<Probe />);
    expect(document.querySelector('[data-hl="error-summary"]')).toBeNull(); // nothing to fix yet
    await act(async () => void fireEvent.click(screen.getByText('Send')));
    await settle();
    const summary = screen.getByRole('region', { name: 'Fix these' });
    const links = within(summary).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Email: Enter an email address', 'Enter your name']);
    expect(links[1]?.getAttribute('href')).toBe(`#${screen.getByLabelText('Name').id}`);
    fireEvent.click(links[1] as HTMLElement);
    expect(document.activeElement).toBe(screen.getByLabelText('Name'));
  });

  it('shows the form’s own message, and a heading level you choose', async () => {
    function Probe() {
      const form = useForm({ initialValues: {}, onSubmit: () => ({ formError: 'Try again later' }) });
      return (
        <form {...form.formProps}>
          <ErrorSummary form={form} headingLevel={3} />
          <SubmitButton form={form}>Send</SubmitButton>
        </form>
      );
    }
    render(<Probe />);
    await act(async () => void fireEvent.click(screen.getByText('Send')));
    await settle();
    expect(screen.getByRole('heading', { level: 3, name: 'There is a problem' })).toBeTruthy();
    expect(screen.getByText('Try again later')).toBeTruthy();
  });
});
