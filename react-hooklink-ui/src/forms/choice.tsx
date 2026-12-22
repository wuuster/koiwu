import { useId, useState, type ChangeEvent, type FocusEvent, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { Field, type FieldPart } from './Field';
import { chain, mergeRefs, withBinding, type Binding, type BoundField, type ClassNames } from './shared';
import type { FieldChrome } from './text';

// ---- Checkbox and Switch: one yes-or-no value ----

export type CheckboxPart = FieldPart | 'input';
export type CheckboxProps<T extends object> = FieldChrome &
  Binding<T> &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size'> & {
    /** Neither on nor off, as for a "select all" that covers some items. The browser and screen readers report it as mixed. */
    indeterminate?: boolean;
    classNames?: ClassNames<CheckboxPart>;
  };

function CheckboxLike<T extends object>({ props, role }: { props: CheckboxProps<T>; role?: 'switch' }) {
  const { form, name, label, hint, error, className, classNames, indeterminate, ...input } = props;
  const parts = classNames as ClassNames<SwitchPart> | undefined;
  return withBinding({ form, name }, { type: 'checkbox' }, (field) => (
    <Field
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? input.id}
      errorId={field?.errorProps.id}
      required={input.required}
      disabled={input.disabled}
      readOnly={input.readOnly}
      inline
      className={className}
      classNames={classNames}
    >
      {(control) => (
        <>
          <input
            data-hl-part="input"
            type="checkbox"
            role={role}
            {...input}
            {...field?.props}
            name={field ? field.props.name : name}
            onChange={chain<[ChangeEvent<HTMLInputElement>]>(field?.props.onChange as never, input.onChange)}
            onBlur={chain<[FocusEvent<HTMLInputElement>]>(field?.props.onBlur as never, input.onBlur)}
            ref={mergeRefs<HTMLInputElement>(field?.props.ref as never, (element) => {
              if (element) element.indeterminate = indeterminate === true;
            })}
            {...control}
            className={parts?.input}
          />
          {role === 'switch' && (
            <span data-hl-part="track" className={parts?.track} aria-hidden="true">
              <span data-hl-part="thumb" className={parts?.thumb} />
            </span>
          )}
        </>
      )}
    </Field>
  ));
}

/**
 * A checkbox with its label. Bound to a form it holds a boolean.
 *
 * <Checkbox form={form} name="agree" label="I agree" />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function Checkbox<T extends object>(props: CheckboxProps<T>) {
  return <CheckboxLike props={props} />;
}

export type SwitchPart = CheckboxPart | 'track' | 'thumb';
export type SwitchProps<T extends object> = Omit<CheckboxProps<T>, 'classNames' | 'indeterminate'> & { classNames?: ClassNames<SwitchPart> };

/**
 * An on-or-off switch. For more than two states, use `StateSwitch`.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function Switch<T extends object>(props: SwitchProps<T>) {
  return <CheckboxLike props={props as CheckboxProps<T>} role="switch" />;
}

// ---- Options: RadioGroup, CheckboxGroup, StateSwitch, Select ----

export interface Option {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

interface ChoiceBase extends FieldChrome {
  required?: boolean;
  disabled?: boolean;
  /** HTML has no read-only state for a group, so this only styles it (`data-readonly`). */
  readOnly?: boolean;
  id?: string;
  /** Called when focus leaves an option. */
  onBlur?: () => void;
}

export type RadioGroupPart = FieldPart | 'option' | 'input' | 'text';
export type RadioGroupProps<T extends object> = ChoiceBase &
  Binding<T> & {
    options: readonly Option[];
    /** The selected value, for use without a form. */
    value?: string;
    defaultValue?: string;
    onValueChange?: (value: string) => void;
    classNames?: ClassNames<RadioGroupPart>;
  };

/** Shared by the components that pick one of several options. */
function useSelection(field: BoundField | undefined, props: { value?: string | undefined; defaultValue?: string | undefined; onValueChange?: ((value: string) => void) | undefined }) {
  const [own, setOwn] = useState(props.defaultValue);
  const value = field ? (typeof field.value === 'string' ? field.value : undefined) : (props.value ?? own);
  const set = (next: string) => {
    if (field) field.setValue(next);
    else if (props.value === undefined) setOwn(next);
    props.onValueChange?.(next);
  };
  return [value, set] as const;
}

function RadioOptions({
  options,
  name,
  value,
  onSelect,
  onBlur,
  disabled,
  required,
  firstRef,
  classNames,
}: {
  options: readonly Option[];
  name: string;
  value: string | undefined;
  onSelect: (value: string) => void;
  onBlur: (() => void) | undefined;
  disabled: boolean | undefined;
  required: boolean | undefined;
  firstRef: ((element: HTMLInputElement | null) => void) | undefined;
  classNames: ClassNames<RadioGroupPart> | undefined;
}) {
  return (
    <>
      {options.map((option, index) => (
        <label key={option.value} data-hl-part="option" className={classNames?.option}>
          <input
            data-hl-part="input"
            className={classNames?.input}
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            // A radio group is required as a whole, and the first radio is the one to focus.
            required={required}
            disabled={disabled || option.disabled}
            ref={index === 0 ? firstRef : undefined}
            onChange={() => onSelect(option.value)}
            onBlur={onBlur}
          />
          <span data-hl-part="text" className={classNames?.text}>
            {option.label}
          </span>
        </label>
      ))}
    </>
  );
}

function RadioGroupView<T extends object>({ props, field }: { props: RadioGroupProps<T>; field: BoundField | undefined }) {
  const { label, hint, error, className, classNames, options, required, disabled, readOnly, id } = props;
  const made = useId();
  const [value, select] = useSelection(field, props);
  return (
    <Field
      kind="radiogroup"
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? id}
      errorId={field?.errorProps.id}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      className={className}
      classNames={classNames}
    >
      {() => (
        <RadioOptions
          options={options}
          name={field ? field.props.name : (props.name ?? made)}
          value={value}
          onSelect={select}
          onBlur={field ? field.blur : props.onBlur}
          disabled={disabled}
          required={required}
          firstRef={field?.props.ref}
          classNames={classNames}
        />
      )}
    </Field>
  );
}

/**
 * Pick one of several options, with native radio buttons: arrow keys, right-to-left and
 * submission work as the browser does them.
 *
 * <RadioGroup form={form} name="plan" label="Plan" options={[{ value: 'free', label: 'Free' }]} />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function RadioGroup<T extends object>(props: RadioGroupProps<T>) {
  return withBinding({ form: props.form, name: props.name }, undefined, (field) => <RadioGroupView props={props} field={field} />);
}

export type StateSwitchPart = 'root' | 'label' | 'required' | 'control' | 'hint' | 'error' | 'option' | 'input' | 'text' | 'track' | 'thumb';
export type StateSwitchProps<T extends object> = Omit<RadioGroupProps<T>, 'classNames'> & { classNames?: ClassNames<StateSwitchPart> };

/**
 * The most states a `StateSwitch` can show.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export const STATE_SWITCH_MAX = 7;

function StateSwitchView<T extends object>({ props, field }: { props: StateSwitchProps<T>; field: BoundField | undefined }) {
  const { label, hint, error, className, classNames, options, required, disabled, readOnly, id } = props;
  const made = useId();
  const [value, select] = useSelection(field, props);
  const index = options.findIndex((option) => option.value === value);
  return (
    <Field
      kind="radiogroup"
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? id}
      errorId={field?.errorProps.id}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      className={className}
      classNames={classNames}
    >
      {() => (
        // The thumb is placed by these two attributes from the stylesheet, so the server's HTML carries no inline style.
        <span data-hl="state-switch" data-count={options.length} data-index={index >= 0 ? index : undefined} className={classNames?.track}>
          <span data-hl-part="thumb" className={classNames?.thumb} aria-hidden="true" />
          <RadioOptions
            options={options}
            name={field ? field.props.name : (props.name ?? made)}
            value={value}
            onSelect={select}
            onBlur={field ? field.blur : props.onBlur}
            disabled={disabled}
            required={required}
            firstRef={field?.props.ref}
            classNames={classNames}
          />
        </span>
      )}
    </Field>
  );
}

/**
 * A switch with 2 to 7 states, as a group of radio buttons: ARIA's `switch` role has only on
 * and off, and native radios give arrow keys, right-to-left behaviour and form submission.
 *
 * <StateSwitch form={form} name="mode" label="Mode" options={[{ value: 'off', label: 'Off' }, { value: 'auto', label: 'Auto' }, { value: 'on', label: 'On' }]} />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function StateSwitch<T extends object>(props: StateSwitchProps<T>) {
  const count = props.options.length;
  if (count < 2 || count > STATE_SWITCH_MAX) throw new RangeError(`StateSwitch shows 2 to ${STATE_SWITCH_MAX} states, and got ${count}. For more, use a Select or a RadioGroup.`);
  return withBinding({ form: props.form, name: props.name }, undefined, (field) => <StateSwitchView props={props} field={field} />);
}

// ---- CheckboxGroup: several yes-or-no values in one list ----

export type CheckboxGroupPart = FieldPart | 'option' | 'input' | 'text';
export type CheckboxGroupProps<T extends object> = ChoiceBase &
  Binding<T> & {
    options: readonly Option[];
    value?: readonly string[];
    defaultValue?: readonly string[];
    onValueChange?: (value: string[]) => void;
    classNames?: ClassNames<CheckboxGroupPart>;
  };

function CheckboxGroupView<T extends object>({ props, field }: { props: CheckboxGroupProps<T>; field: BoundField | undefined }) {
  const { label, hint, error, className, classNames, options, disabled, readOnly, id } = props;
  const [own, setOwn] = useState<readonly string[]>(props.defaultValue ?? []);
  const current: readonly string[] = field ? (Array.isArray(field.value) ? (field.value as string[]) : []) : (props.value ?? own);
  const toggle = (value: string, on: boolean) => {
    const next = on ? [...current, value] : current.filter((item) => item !== value);
    if (field) field.setValue(next);
    else if (props.value === undefined) setOwn(next);
    props.onValueChange?.(next);
  };
  return (
    <Field
      kind="group"
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? id}
      errorId={field?.errorProps.id}
      disabled={disabled}
      readOnly={readOnly}
      className={className}
      classNames={classNames}
    >
      {() =>
        options.map((option, index) => (
          <label key={option.value} data-hl-part="option" className={classNames?.option}>
            <input
              data-hl-part="input"
              className={classNames?.input}
              type="checkbox"
              name={field ? field.props.name : props.name}
              value={option.value}
              checked={current.includes(option.value)}
              disabled={disabled || option.disabled}
              ref={index === 0 ? (field?.props.ref as never) : undefined}
              onChange={(event) => toggle(option.value, event.target.checked)}
              onBlur={field ? field.blur : props.onBlur}
            />
            <span data-hl-part="text" className={classNames?.text}>
              {option.label}
            </span>
          </label>
        ))
      }
    </Field>
  );
}

/**
 * Pick any number of options. Bound to a form it holds a list of the chosen values.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function CheckboxGroup<T extends object>(props: CheckboxGroupProps<T>) {
  return withBinding({ form: props.form, name: props.name }, undefined, (field) => <CheckboxGroupView props={props} field={field} />);
}

// ---- Select ----

export type SelectPart = FieldPart | 'select' | 'option';
export type SelectProps<T extends object> = FieldChrome &
  Binding<T> &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'form' | 'name' | 'size' | 'multiple' | 'children'> & {
    options: readonly Option[];
    /** A first, empty option that asks for a choice, such as "Choose a country". */
    placeholder?: string;
    classNames?: ClassNames<SelectPart>;
  };

/**
 * A native select menu with its label, hint and message.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function Select<T extends object>(props: SelectProps<T>) {
  const { form, name, label, hint, error, className, classNames, options, placeholder, ...select } = props;
  return withBinding({ form, name }, undefined, (field) => (
    <Field
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? select.id}
      errorId={field?.errorProps.id}
      required={select.required}
      disabled={select.disabled}
      className={className}
      classNames={classNames}
    >
      {(control) => (
        <select
          data-hl-part="select"
          {...select}
          {...field?.props}
          name={field ? field.props.name : name}
          onChange={chain<[ChangeEvent<HTMLSelectElement>]>(field?.props.onChange as never, select.onChange)}
          onBlur={chain<[FocusEvent<HTMLSelectElement>]>(field?.props.onBlur as never, select.onBlur)}
          ref={field?.props.ref as never}
          {...control}
          className={classNames?.select}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled} data-hl-part="option" className={classNames?.option}>
              {typeof option.label === 'string' ? option.label : option.value}
            </option>
          ))}
        </select>
      )}
    </Field>
  ));
}
