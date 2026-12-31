import { useForm } from '@koiwu/react-hooklink';
import { cleanup, act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CurrencyField, DateField, NumberField, SearchField, normalizeDecimal } from './index';

const settle = () => act(async () => {});
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });

describe('SearchField', () => {
  it('is a search input that offers to clear itself once it has text', () => {
    render(<SearchField label="Search" defaultValue="" />);
    const input = screen.getByRole('searchbox', { name: 'Search' }) as HTMLInputElement;
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    type(input, 'cats');
    const clear = screen.getByRole('button', { name: 'Clear search' });
    expect(clear.getAttribute('type')).toBe('button');
    fireEvent.click(clear);
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
  });

  it('starts with a clear button when it starts with text, and clearing tells a controlling parent', () => {
    const onChange = vi.fn();
    function Parent() {
      const [text, setText] = useState('dogs');
      return <SearchField label="Search" value={text} onChange={(event) => (setText(event.target.value), onChange(event.target.value))} clearLabel="Empty" />;
    }
    render(<Parent />);
    fireEvent.click(screen.getByRole('button', { name: 'Empty' }));
    expect(onChange).toHaveBeenLastCalledWith('');
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
  });

  it('Escape empties it, and Enter says what was searched for', () => {
    const onSearch = vi.fn();
    render(<SearchField label="Search" defaultValue="cat" onSearch={onSearch} />);
    const input = screen.getByRole('searchbox') as HTMLInputElement;
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSearch).toHaveBeenCalledWith('cat');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('');
    // Nothing to empty: Escape is left alone for a dialog or menu around it.
    const notPrevented = fireEvent.keyDown(input, { key: 'Escape' });
    expect(notPrevented).toBe(true);
  });

  it('has no clear button when it cannot be edited', () => {
    render(<SearchField label="Search" defaultValue="x" readOnly />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('bound to a form, holds text and clears the field', async () => {
    let form!: ReturnType<typeof useForm<{ q: string }>>;
    function Probe() {
      form = useForm<{ q: string }>({ initialValues: { q: '' } });
      return <SearchField form={form} name="q" label="Search" />;
    }
    render(<Probe />);
    type(screen.getByRole('searchbox'), 'tea');
    expect(form.getValue('q')).toBe('tea');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    await settle();
    expect(form.getValue('q')).toBe('');
  });
});

describe('DateField', () => {
  it('is a native date input with min and max, and its value is the text the browser gives', () => {
    const onChange = vi.fn();
    render(<DateField label="Start" min="2026-01-01" max="2026-12-31" defaultValue="2026-05-04" onChange={onChange} />);
    const input = screen.getByLabelText('Start') as HTMLInputElement;
    expect(input.type).toBe('date');
    expect(input.min).toBe('2026-01-01');
    expect(input.max).toBe('2026-12-31');
    expect(input.value).toBe('2026-05-04');
    type(input, '2026-06-30');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('can be a time, month or week picker, and bound to a form', () => {
    let form!: ReturnType<typeof useForm<{ at: string }>>;
    function Probe() {
      form = useForm<{ at: string }>({ initialValues: { at: '' } });
      return <DateField form={form} name="at" label="At" type="time" />;
    }
    render(<Probe />);
    const input = screen.getByLabelText('At') as HTMLInputElement;
    expect(input.type).toBe('time');
    type(input, '09:30');
    expect(form.getValue('at')).toBe('09:30');
  });
});

describe('NumberField', () => {
  it('is a spinbutton that says its number, minimum and maximum', () => {
    render(<NumberField label="Quantity" defaultValue={3} min={1} max={10} />);
    const input = screen.getByRole('spinbutton', { name: 'Quantity' }) as HTMLInputElement;
    expect(input.value).toBe('3');
    expect(input.getAttribute('aria-valuenow')).toBe('3');
    expect(input.getAttribute('aria-valuemin')).toBe('1');
    expect(input.getAttribute('aria-valuemax')).toBe('10');
    expect(input.type).toBe('text');
    expect(input.inputMode).toBe('numeric');
  });

  it('reports numbers, and undefined when there is none', () => {
    const onValueChange = vi.fn();
    render(<NumberField label="N" onValueChange={onValueChange} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    type(input, '12');
    expect(onValueChange).toHaveBeenLastCalledWith(12);
    type(input, '12.');
    expect(input.value).toBe('12.'); // the text being typed is not rewritten
    expect(onValueChange).toHaveBeenLastCalledWith(12);
    type(input, '12.5');
    expect(onValueChange).toHaveBeenLastCalledWith(12.5);
    type(input, '');
    expect(onValueChange).toHaveBeenLastCalledWith(undefined);
  });

  it('does not take letters, a second decimal mark, or a minus when negatives are not allowed', () => {
    render(<NumberField label="N" defaultValue={5} min={0} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    type(input, '5a');
    expect(input.value).toBe('5');
    type(input, '5.5.5');
    expect(input.value).toBe('5');
    type(input, '-5');
    expect(input.value).toBe('5');
  });

  it('takes a minus when there is no minimum, and holds no number while only the minus is typed', () => {
    const onValueChange = vi.fn();
    render(<NumberField label="N" onValueChange={onValueChange} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    type(input, '-');
    expect(input.value).toBe('-');
    expect(onValueChange).toHaveBeenLastCalledWith(undefined);
    type(input, '-4');
    expect(onValueChange).toHaveBeenLastCalledWith(-4);
    expect(input.inputMode).toBe('decimal');
  });

  it('arrow keys step, Page keys step by ten, and the number stays inside min and max', () => {
    const onValueChange = vi.fn();
    render(<NumberField label="N" defaultValue={5} min={0} max={20} onValueChange={onValueChange} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe('6');
    fireEvent.keyDown(input, { key: 'PageUp' });
    expect(input.value).toBe('16');
    fireEvent.keyDown(input, { key: 'PageUp' });
    expect(input.value).toBe('20');
    fireEvent.keyDown(input, { key: 'PageDown' });
    fireEvent.keyDown(input, { key: 'PageDown' });
    expect(input.value).toBe('0');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.value).toBe('0');
    // Other keys are the text field's own.
    expect(fireEvent.keyDown(input, { key: 'Home' })).toBe(true);
    expect(onValueChange).toHaveBeenLastCalledWith(0);
  });

  it('steps by decimals without floating point noise', () => {
    render(<NumberField label="N" defaultValue={0.1} step={0.1} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe('0.2');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe('0.3');
  });

  it('steps from empty to the minimum plus a step, and does not step when read only', () => {
    const { unmount } = render(<NumberField label="N" min={5} step={2} />);
    fireEvent.keyDown(screen.getByRole('spinbutton'), { key: 'ArrowUp' });
    expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('7');
    unmount();
    render(<NumberField label="N" defaultValue={1} readOnly />);
    fireEvent.keyDown(screen.getByRole('spinbutton'), { key: 'ArrowUp' });
    expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('1');
  });

  it('brings an out-of-range number back when the field is left', () => {
    render(<NumberField label="N" defaultValue={5} min={1} max={10} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    type(input, '50');
    expect(input.value).toBe('50'); // not rewritten while typing
    fireEvent.blur(input);
    expect(input.value).toBe('10');
  });

  it('can use a comma as the decimal mark', () => {
    const onValueChange = vi.fn();
    render(<NumberField label="N" decimalSeparator="," defaultValue={1.5} onValueChange={onValueChange} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    expect(input.value).toBe('1,5');
    type(input, '2,25');
    expect(onValueChange).toHaveBeenLastCalledWith(2.25);
    type(input, '2.25');
    expect(input.value).toBe('2,25'); // a dot is not this field's decimal mark
  });

  it('is controlled when given a value, with null for empty', () => {
    const { rerender } = render(<NumberField label="N" value={4} onValueChange={() => {}} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    type(input, '9');
    expect(input.value).toBe('4');
    rerender(<NumberField label="N" value={null} onValueChange={() => {}} />);
    expect(input.value).toBe('');
  });

  it('bound to a form, holds a number, follows a reset and shows the form’s message', async () => {
    let form!: ReturnType<typeof useForm<{ n: number | undefined }>>;
    function Probe() {
      form = useForm<{ n: number | undefined }>({ initialValues: { n: 3 }, fields: { n: { validate: (v) => ((v as number) > 5 ? undefined : 'More than 5') } } });
      return <NumberField form={form} name="n" label="N" />;
    }
    render(<Probe />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    type(input, '2');
    expect(form.getValue('n')).toBe(2);
    fireEvent.blur(input);
    await settle();
    expect(screen.getByText('More than 5')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    await act(async () => form.reset());
    expect(input.value).toBe('3');
    type(input, '');
    expect(form.getValue('n')).toBeUndefined();
  });
});

describe('normalizeDecimal', () => {
  it.each([
    ['12', 2, '12.00'],
    ['12.', 2, '12.00'],
    ['12.5', 2, '12.50'],
    ['.5', 2, '0.50'],
    ['007.1', 2, '7.10'],
    ['0', 2, '0.00'],
    ['12.345', 2, '12.34'],
    ['', 2, ''],
    ['.', 2, ''],
    ['-', 2, ''],
    ['12', 0, '12'],
    ['12.9', 0, '12'],
    ['5', 3, '5.000'],
  ])('%s with %i places is %s', (text, digits, expected) => {
    expect(normalizeDecimal(text, digits)).toBe(expected);
  });

  it('keeps a minus only when negatives are allowed and the amount is not zero', () => {
    expect(normalizeDecimal('-5', 2)).toBe('5.00');
    expect(normalizeDecimal('-5', 2, true)).toBe('-5.00');
    expect(normalizeDecimal('-0', 2, true)).toBe('0.00');
    expect(normalizeDecimal('-0.00', 2, true)).toBe('0.00');
    expect(normalizeDecimal('-0.01', 2, true)).toBe('-0.01');
  });

  it('never goes through a floating point number', () => {
    expect(normalizeDecimal('0.1', 2)).toBe('0.10');
    expect(normalizeDecimal('9007199254740993.10', 2)).toBe('9007199254740993.10');
  });
});

describe('CurrencyField', () => {
  it('shows the symbol, allows the currency’s places, and fills them in when left', () => {
    const onValueChange = vi.fn();
    render(<CurrencyField label="Amount" currency="USD" onValueChange={onValueChange} />);
    const input = screen.getByLabelText('Amount') as HTMLInputElement;
    expect(document.querySelector('[data-hl-part="currency"]')?.textContent).toBe('$');
    expect(document.querySelector('[data-hl-part="currency"]')?.getAttribute('aria-hidden')).toBe('true');
    expect(input.inputMode).toBe('decimal');
    type(input, '12.5');
    expect(onValueChange).toHaveBeenLastCalledWith('12.5');
    type(input, '12.567');
    expect(input.value).toBe('12.5'); // a third place is not typed
    fireEvent.blur(input);
    expect(input.value).toBe('12.50');
    expect(onValueChange).toHaveBeenLastCalledWith('12.50');
  });

  it('does not take letters or negatives unless allowed', () => {
    const { unmount } = render(<CurrencyField label="A" currency="USD" defaultValue="5" />);
    type(screen.getByLabelText('A'), '-5');
    expect((screen.getByLabelText('A') as HTMLInputElement).value).toBe('5');
    type(screen.getByLabelText('A'), '5x');
    expect((screen.getByLabelText('A') as HTMLInputElement).value).toBe('5');
    unmount();
    render(<CurrencyField label="A" currency="USD" allowNegative />);
    type(screen.getByLabelText('A'), '-5');
    fireEvent.blur(screen.getByLabelText('A'));
    expect((screen.getByLabelText('A') as HTMLInputElement).value).toBe('-5.00');
  });

  it('uses the currency’s own number of places: none for yen, three for dinars', () => {
    const { unmount } = render(<CurrencyField label="A" currency="JPY" />);
    const yen = screen.getByLabelText('A') as HTMLInputElement;
    expect(yen.inputMode).toBe('numeric');
    type(yen, '12.5');
    expect(yen.value).toBe(''); // no decimal mark for a currency without decimals
    type(yen, '125');
    fireEvent.blur(yen);
    expect(yen.value).toBe('125');
    unmount();
    render(<CurrencyField label="A" currency="KWD" />);
    type(screen.getByLabelText('A'), '1.5');
    fireEvent.blur(screen.getByLabelText('A'));
    expect((screen.getByLabelText('A') as HTMLInputElement).value).toBe('1.500');
  });

  it('puts the symbol after the amount where the locale does, and works without a currency', () => {
    const { unmount } = render(<CurrencyField label="A" currency="EUR" locale="fr-FR" />);
    expect(document.querySelector('[data-hl-part="currency-box"]')?.getAttribute('data-position')).toBe('after');
    unmount();
    render(<CurrencyField label="A" />);
    expect(document.querySelector('[data-hl-part="currency"]')).toBeNull();
    expect(document.querySelector('[data-hl-part="currency-box"]')?.hasAttribute('data-position')).toBe(false);
  });

  it('takes the number of places and the decimal mark from props', () => {
    render(<CurrencyField label="A" digits={1} decimalSeparator="," defaultValue="2.5" />);
    const input = screen.getByLabelText('A') as HTMLInputElement;
    expect(input.value).toBe('2,5');
    type(input, '3,25');
    expect(input.value).toBe('2,5');
    type(input, '3');
    fireEvent.blur(input);
    expect(input.value).toBe('3,0');
  });

  it('survives a currency code the browser does not know', () => {
    render(<CurrencyField label="A" currency="NOPE1" />);
    expect(document.querySelector('[data-hl-part="currency"]')?.textContent).toBe('NOPE1');
  });

  it('bound to a form, keeps the amount as a string and follows a reset', async () => {
    let form!: ReturnType<typeof useForm<{ amount: string }>>;
    function Probe() {
      form = useForm<{ amount: string }>({ initialValues: { amount: '0.10' }, fields: { amount: { validate: (v) => (Number(v) > 0.5 ? undefined : 'At least 0.50') } } });
      return <CurrencyField form={form} name="amount" label="Amount" currency="USD" />;
    }
    render(<Probe />);
    const input = screen.getByLabelText('Amount') as HTMLInputElement;
    expect(input.value).toBe('0.10');
    type(input, '1');
    fireEvent.blur(input);
    await settle();
    expect(form.getValue('amount')).toBe('1.00');
    type(input, '0.2');
    fireEvent.blur(input);
    await settle();
    expect(screen.getByText('At least 0.50')).toBeTruthy();
    await act(async () => form.reset());
    expect(input.value).toBe('0.10');
  });
});

describe('CurrencyField and a whole amount pasted or filled in', () => {
  const take = (props: { currency?: string; locale?: string; decimalSeparator?: '.' | ','; allowNegative?: boolean }, text: string) => {
    const onValueChange = vi.fn();
    const { unmount } = render(<CurrencyField label="A" currency="USD" onValueChange={onValueChange} {...props} />);
    type(screen.getByLabelText('A'), text);
    const shown = (screen.getByLabelText('A') as HTMLInputElement).value;
    unmount();
    return { value: onValueChange.mock.calls.at(-1)?.[0] as string | undefined, shown };
  };

  it('reads the currency’s symbol or code and the locale’s grouping, and keeps a plain decimal string', () => {
    for (const text of ['$1,234.50', '1,234.50', ' $ 1,234.50 ', '1,234.50 USD', 'US$1,234.50', '$1234.50']) expect(take({}, text)).toEqual({ value: '1234.50', shown: '1234.50' });
    expect(take({ currency: 'EUR', locale: 'de-DE', decimalSeparator: ',' }, '1.234,50 €')).toEqual({ value: '1234.50', shown: '1234,50' });
    expect(take({ currency: 'EUR', locale: 'fr-FR', decimalSeparator: ',' }, '1 234,50 €').value).toBe('1234.50');
    expect(take({ currency: 'INR', locale: 'en-IN' }, '₹12,34,567.00').value).toBe('1234567.00');
    expect(take({ allowNegative: true }, '-$1,234.50').value).toBe('-1234.50');
    expect(take({ allowNegative: true }, '$-5').value).toBe('-5');
    expect(take({ allowNegative: true }, '−$5.00').value).toBe('-5.00');
  });

  it('refuses a bare amount put in at once when the locale groups with the decimal mark, and still takes it typed', () => {
    const props = { currency: 'EUR', locale: 'de-DE', digits: 3 } as Parameters<typeof take>[0];
    for (const text of ['1.234', '12.50']) expect(take(props, text).value).toBeUndefined();
    expect(take(props, '1234').value).toBe('1234');
    const onValueChange = vi.fn();
    render(<CurrencyField label="A" {...props} onValueChange={onValueChange} />);
    for (const text of ['1', '1.', '1.2', '1.23', '1.234']) type(screen.getByLabelText('A'), text);
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe('1.234');
  });

  it('refuses what could mean something else', () => {
    // a comma that does not group thousands is not dropped: 12,50 must never become 1250
    for (const text of ['12,50', '1,23,456', '1,2345', '€5', '$', '$1,234.505', '1.234,50', '-$5', 'about $5']) expect(take({}, text)).toEqual({ value: undefined, shown: '' });
    // the locale groups with the same mark as the decimals: ambiguous
    expect(take({ currency: 'EUR', locale: 'de-DE' }, '1.234.50').value).toBeUndefined();
    // and with three places "1.234 €" would be read as a thousandth of what it says
    for (const text of ['1.234 €', '€1.234', '1.234€']) expect(take({ currency: 'EUR', locale: 'de-DE', digits: 3 } as Parameters<typeof take>[0], text).value).toBeUndefined();
    expect(take({ decimalSeparator: ',', digits: 3 } as Parameters<typeof take>[0], '$1,234').value).toBeUndefined();
  });
});

describe('CurrencyField and two pasted or dropped cells', () => {
  it('refuses them before the input turns the break into a space, and takes one cell with its line end', () => {
    render(<CurrencyField label="Cells" currency="EUR" locale="fr-FR" decimalSeparator="," />);
    const input = screen.getByLabelText('Cells');
    const data = (text: string) => ({ getData: () => text });
    for (const text of ['1\t234', '1\r\n234', '1\u2028234', '1\u2029234']) {
      expect(fireEvent.paste(input, { clipboardData: data(text) })).toBe(false);
      expect(fireEvent.drop(input, { dataTransfer: data(text) })).toBe(false);
    }
    expect(fireEvent.paste(input, { clipboardData: data('1 234,50\r\n') })).toBe(true);
    for (const text of ['1\u2028234', '1\u2029234']) {
      fireEvent.change(input, { target: { value: text } });
      expect((input as HTMLInputElement).value).toBe('');
    }
    // a handler of the app’s that stops the event does not get round the check
    cleanup();
    render(<CurrencyField label="Own" currency="EUR" onPaste={(event) => event.stopPropagation()} />);
    expect(fireEvent.paste(screen.getByLabelText('Own'), { clipboardData: data('1\n234') })).toBe(false);
  });
});
