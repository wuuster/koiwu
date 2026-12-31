import { useRef, useState, type FocusEvent, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { Field, type FieldPart } from './Field';
import { chain, mergeRefs, withBinding, type Binding, type BoundField, type ClassNames } from './shared';
import type { FieldChrome } from './text';

// ---- Shared by NumberField and CurrencyField ----

type Separator = '.' | ',';

const decimalsOf = (n: number) => {
  const text = String(n);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
};

/** Rounds away the noise of floating point: 0.1 + 0.2 is 0.3. */
const roundTo = (n: number, decimals: number) => Number(n.toFixed(Math.min(decimals, 20)));

const toText = (text: string, separator: Separator) => (separator === '.' ? text : text.replace('.', separator));
const fromText = (text: string, separator: Separator) => (separator === '.' ? text : text.replace(separator, '.'));

/**
 * Turns what was typed into the decimal string it stands for, with exactly `digits` places:
 * `12` and `12.` and `12.5` become `12.00` and `12.50` for 2 places. Text with no digits is empty,
 * and minus zero has no minus. The value never passes through a floating point number.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/numbers-and-money.md
 */
export function normalizeDecimal(text: string, digits: number, allowNegative = false): string {
  const negative = allowNegative && text.startsWith('-');
  const body = text.replace('-', '');
  const [whole = '', fraction = ''] = body.split('.');
  if (!/\d/.test(whole + fraction)) return '';
  const integer = whole.replace(/^0+(?=\d)/, '') || '0';
  const places = fraction.padEnd(digits, '0').slice(0, digits);
  const result = digits > 0 ? `${integer}.${places}` : integer;
  return negative && /[1-9]/.test(result) ? `-${result}` : result;
}

// ---- NumberField ----

export type NumberFieldPart = FieldPart | 'input';
export type NumberFieldProps<T extends object> = FieldChrome &
  Binding<T> &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'step'> & {
    /** The number, for use without a form. `null` is an empty field. */
    value?: number | null;
    defaultValue?: number;
    /** Called with the number, or `undefined` when the field is emptied or holds no number yet. */
    onValueChange?: (value: number | undefined) => void;
    min?: number;
    max?: number;
    /** What the arrow keys add. Default 1; Page Up and Page Down add ten times as much. */
    step?: number;
    /** Which mark separates the decimals in what is typed and shown. Default `'.'`. */
    decimalSeparator?: Separator;
    classNames?: ClassNames<NumberFieldPart>;
  };

function NumberView<T extends object>({ props, field }: { props: NumberFieldProps<T>; field: BoundField | undefined }) {
  const { form, name, label, hint, error, className, classNames, value: controlled, defaultValue, onValueChange, min, max, step = 1, decimalSeparator = '.', ...input } = props;
  const [own, setOwn] = useState<number | undefined>(defaultValue);
  const [draft, setDraft] = useState<string | null>(null);
  const element = useRef<HTMLInputElement | null>(null);

  const stored = field ? field.value : controlled !== undefined ? controlled : own;
  const value = typeof stored === 'number' && Number.isFinite(stored) ? stored : undefined;
  const negativeOk = min === undefined || min < 0;
  const allowed = new RegExp(`^${negativeOk ? '-?' : ''}\\d*(\\${decimalSeparator}\\d*)?$`);

  const parse = (text: string): number | undefined => {
    const plain = fromText(text, decimalSeparator);
    return /\d/.test(plain) ? Number(plain) : undefined;
  };
  // What is shown: the text being typed while it still stands for the number, otherwise the number.
  const shown = draft !== null && parse(draft) === value ? draft : value === undefined ? '' : toText(String(value), decimalSeparator);

  const commit = (next: number | undefined) => {
    if (field) field.setValue(next);
    else if (controlled === undefined) setOwn(next);
    onValueChange?.(next);
  };
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const places = Math.max(decimalsOf(step), min === undefined ? 0 : decimalsOf(min));

  const nudge = (times: number) => {
    const base = value ?? min ?? 0;
    setDraft(null);
    commit(clamp(roundTo(base + times * step, Math.max(places, value === undefined ? 0 : decimalsOf(value)))));
  };

  const integerOnly = Number.isInteger(step) && (min ?? -1) >= 0 && Number.isInteger(min ?? 0);
  return (
    <Field
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? input.id}
      errorId={field?.errorProps.id}
      required={input.required}
      disabled={input.disabled}
      readOnly={input.readOnly}
      className={className}
      classNames={classNames}
    >
      {(control) => (
        <input
          data-hl-part="input"
          autoComplete="off"
          {...input}
          type="text"
          role="spinbutton"
          inputMode={integerOnly ? 'numeric' : 'decimal'}
          name={field ? field.props.name : name}
          value={shown}
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
          onChange={(event) => {
            const text = event.target.value;
            if (!allowed.test(text)) return; // letters and a second decimal mark are not typed
            setDraft(text);
            commit(parse(text));
          }}
          onBlur={chain<[FocusEvent<HTMLInputElement>]>(
            () => {
              setDraft(null);
              if (value !== undefined && clamp(value) !== value) commit(clamp(value));
            },
            field ? () => field.blur() : undefined,
            input.onBlur,
          )}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
            input.onKeyDown?.(event);
            if (event.defaultPrevented || input.readOnly || input.disabled) return;
            const times = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[event.key];
            if (times === undefined) return;
            event.preventDefault();
            nudge(times);
          }}
          ref={mergeRefs(element, field?.props.ref as never)}
          {...control}
          className={classNames?.input}
        />
      )}
    </Field>
  );
}

/**
 * A number input. It is a text input with the `spinbutton` role rather than `type="number"`, so
 * what is typed is never lost to the browser's own rules: no scroll-wheel changes, no letters, the
 * same behaviour in every browser. Arrow keys step, and `min` and `max` apply when the field is left.
 * Bound to a form it holds a number, or `undefined` when empty. For money, use `CurrencyField`.
 *
 * <NumberField form={form} name="quantity" label="Quantity" min={1} max={99} />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/numbers-and-money.md
 */
export function NumberField<T extends object>(props: NumberFieldProps<T>) {
  return withBinding({ form: props.form, name: props.name } as Binding<T>, undefined, (field) => <NumberView props={props} field={field} />);
}

// ---- CurrencyField ----

export type CurrencyFieldPart = FieldPart | 'input' | 'currency';
export type CurrencyFieldProps<T extends object> = FieldChrome &
  Binding<T> &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size' | 'value' | 'defaultValue' | 'onChange'> & {
    /** The amount as a decimal string such as `"12.50"`, for use without a form. */
    value?: string;
    defaultValue?: string;
    onValueChange?: (value: string) => void;
    /** An ISO 4217 code such as `"USD"`. It shows the currency's symbol and sets the number of decimal places. */
    currency?: string;
    /** Language for the symbol. Default `'en-US'`. */
    locale?: string;
    /** Decimal places, when you want something other than the currency's own. */
    digits?: number;
    /** Allow amounts below zero. Default `false`. */
    allowNegative?: boolean;
    decimalSeparator?: Separator;
    classNames?: ClassNames<CurrencyFieldPart>;
  };

/** The symbol, which side of the amount it goes, and how many decimals the currency has. */
function describeCurrency(currency: string | undefined, locale: string) {
  if (!currency) return { symbol: undefined, before: true, digits: 2 };
  try {
    const format = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' });
    const parts = format.formatToParts(1);
    const symbolAt = parts.findIndex((part) => part.type === 'currency');
    const integerAt = parts.findIndex((part) => part.type === 'integer');
    return { symbol: parts[symbolAt]?.value, before: symbolAt < integerAt, digits: format.resolvedOptions().maximumFractionDigits ?? 2 };
  } catch {
    return { symbol: currency, before: true, digits: 2 };
  }
}

/** What the locale puts between thousands. */
function groupMark(locale: string): string {
  try {
    return new Intl.NumberFormat(locale).formatToParts(100000).find((part) => part.type === 'group')?.value ?? ',';
  } catch {
    return ','; // an unknown locale
  }
}

/**
 * A whole amount as written elsewhere ("$1,234.50", "1.234,50 €") in the field's own form ("1234.50", "1234,50"), or null.
 * A grouping mark is dropped only where the locale would put one, so that "12,50" is refused and never read as 1250.
 */
function readAmount(text: string, currency: string | undefined, locale: string, separator: Separator): string | null {
  const space = (t: string) => t.replace(/[^\S\t\u2028\u2029]/g, ' '); // those three part two values, and are not grouping
  let rest = space(text).replace(/\u2212/g, '-').trim();
  let sign = '';
  const minus = () => {
    if (!sign && rest.startsWith('-')) {
      sign = '-';
      rest = rest.slice(1).trim();
    }
  };
  const group = space(groupMark(locale));
  const marks: string[] = [];
  try {
    if (currency) {
      marks.push(currency);
      for (const currencyDisplay of ['symbol', 'narrowSymbol'] as const) {
        const mark = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay }).formatToParts(1).find((part) => part.type === 'currency')?.value;
        if (mark) marks.push(mark);
      }
      marks.push(...marks.filter((mark) => mark.length === 1).map((mark) => `${currency.slice(0, 2)}${mark}`)); // "US$"
    }
  } catch {
    /* an unknown locale or currency: only plain digits and grouping are read */
  }
  minus();
  for (const mark of marks.sort((a, b) => b.length - a.length)) {
    if (rest.startsWith(mark)) rest = rest.slice(mark.length).trim();
    else if (rest.endsWith(mark)) rest = rest.slice(0, -mark.length).trim();
    else continue;
    break;
  }
  minus();
  const [whole = '', ...fraction] = rest.split(separator);
  const digits = whole.split(group).join('');
  // where the locale groups with the field's decimal mark, "1.234" could be either number, so no decimals are read
  if (fraction.length > (group === separator ? 0 : 1) || !/^\d+$/.test(digits)) return null;
  if (digits !== whole) {
    const written = ['always', true].map((useGrouping) => space(new Intl.NumberFormat(locale, { useGrouping } as Intl.NumberFormatOptions).format(BigInt(digits))));
    if (!written.includes(whole)) return null;
  }
  return `${sign}${digits}${fraction.length ? separator + fraction[0] : ''}`;
}

// An input turns the new line between two cells into a space, which may be the grouping mark, so they are refused before that.
const oneCell = (event: { clipboardData?: DataTransfer; dataTransfer?: DataTransfer; preventDefault: () => void }) => /[\t\u2028\u2029\n-\r]/.test((event.clipboardData || event.dataTransfer)!.getData('text').trim()) && event.preventDefault();

function CurrencyView<T extends object>({ props, field }: { props: CurrencyFieldProps<T>; field: BoundField | undefined }) {
  const { form, name, label, hint, error, className, classNames, value: controlled, defaultValue, onValueChange, currency, locale = 'en-US', digits: digitsProp, allowNegative = false, decimalSeparator = '.', ...rest } = props;
  const { symbol, before, digits: currencyDigits } = describeCurrency(currency, locale);
  const digits = digitsProp ?? currencyDigits;
  const [own, setOwn] = useState(defaultValue ?? '');
  const stored = field ? field.value : controlled !== undefined ? controlled : own;
  const value = typeof stored === 'string' ? stored : '';
  const allowed = new RegExp(`^${allowNegative ? '-?' : ''}\\d*${digits > 0 ? `(\\${decimalSeparator}\\d{0,${digits}})?` : ''}$`);

  const commit = (next: string) => {
    if (field) field.setValue(next);
    else if (controlled === undefined) setOwn(next);
    onValueChange?.(next);
  };
  return (
    <Field
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? rest.id}
      errorId={field?.errorProps.id}
      required={rest.required}
      disabled={rest.disabled}
      readOnly={rest.readOnly}
      className={className}
      classNames={classNames}
    >
      {(control) => (
        <span onPasteCapture={oneCell} onDropCapture={oneCell} data-hl-part="currency-box" data-position={symbol ? (before ? 'before' : 'after') : undefined} className={classNames?.currency}>
          {symbol && before && <span data-hl-part="currency" aria-hidden="true">{symbol}</span>}
          <input
            data-hl-part="input"
            autoComplete="off"
            {...rest}
            type="text"
            inputMode={digits > 0 ? 'decimal' : 'numeric'}
            name={field ? field.props.name : name}
            value={toText(value, decimalSeparator)}
            onChange={(event) => {
              let text: string | null = event.target.value;
              // Put in at once, "1.234" may be another field's or page's thousands, where the locale groups with the decimal mark.
              const atOnce = text.length - value.length > 1 || /^insert(From|Replacement)/.test((event.nativeEvent as InputEvent).inputType);
              if (atOnce && text.includes(decimalSeparator) && groupMark(locale) === decimalSeparator) return;
              // pasted or filled in with a symbol and grouping
              if (!allowed.test(text)) text = readAmount(text, currency, locale, decimalSeparator);
              if (text === null || !allowed.test(text)) return;
              commit(fromText(text, decimalSeparator));
            }}
            onBlur={chain<[FocusEvent<HTMLInputElement>]>(
              () => {
                const clean = normalizeDecimal(value, digits, allowNegative);
                if (clean !== value) commit(clean);
              },
              field ? () => field.blur() : undefined,
              rest.onBlur,
            )}
            ref={field?.props.ref as never}
            {...control}
            className={classNames?.input}
          />
          {symbol && !before && <span data-hl-part="currency" aria-hidden="true">{symbol}</span>}
        </span>
      )}
    </Field>
  );
}

/**
 * An amount of money. The value is a decimal string such as `"12.50"` and never a floating point
 * number, so cents cannot drift: `"0.10"` stays `"0.10"`. It allows only as many places as the
 * currency has, and fills them in when the field is left.
 *
 * <CurrencyField form={form} name="amount" label="Amount" currency="USD" />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/numbers-and-money.md
 */
export function CurrencyField<T extends object>(props: CurrencyFieldProps<T>) {
  return withBinding({ form: props.form, name: props.name } as Binding<T>, undefined, (field) => <CurrencyView props={props} field={field} />);
}
