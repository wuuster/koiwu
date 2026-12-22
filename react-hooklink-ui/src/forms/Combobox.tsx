import { useEffect, useId, useRef, useState, type FocusEvent, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { Field, type FieldPart } from './Field';
import { mergeRefs, withBinding, type Binding, type BoundField, type ClassNames } from './shared';
import type { FieldChrome } from './text';

export interface ComboboxOption {
  value: string;
  /** What is shown, and what typing is matched against. */
  label: string;
  disabled?: boolean;
}

export type ComboboxPart = FieldPart | 'input' | 'combobox' | 'popup' | 'listbox' | 'option' | 'empty' | 'status';
export type ComboboxProps<T extends object> = FieldChrome &
  Binding<T> &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size' | 'value' | 'defaultValue' | 'onChange' | 'role' | 'list'> & {
    options: readonly ComboboxOption[];
    /** The chosen option's `value`, for use without a form. `''` is nothing chosen. */
    value?: string;
    defaultValue?: string;
    onValueChange?: (value: string) => void;
    /** Called as the person types. To load options from a server, set options from it and pass `filter={false}`. */
    onInputChange?: (text: string) => void;
    /** Which options match the text. Default: the label contains it, ignoring case. `false` shows all of `options`. */
    filter?: false | ((option: ComboboxOption, text: string) => boolean);
    /** Accept text that is not an option. The value is then the text itself. Default `false`. */
    allowCustom?: boolean;
    /** The most options shown at once. Default 100. */
    limit?: number;
    /** Shown, and announced, when nothing matches. Default: "No results". */
    emptyLabel?: string;
    /** Announced when the list changes. Default: "5 results". */
    resultsLabel?: (count: number) => string;
    classNames?: ClassNames<ComboboxPart>;
  };

const defaultFilter = (option: ComboboxOption, text: string) => option.label.toLocaleLowerCase().includes(text.trim().toLocaleLowerCase());
const defaultResults = (count: number) => (count === 1 ? '1 result' : `${count} results`);

function ComboboxView<T extends object>({ props, field }: { props: ComboboxProps<T>; field: BoundField | undefined }) {
  const {
    form,
    name,
    label,
    hint,
    error,
    className,
    classNames,
    options,
    value: controlled,
    defaultValue,
    onValueChange,
    onInputChange,
    filter,
    allowCustom = false,
    limit = 100,
    emptyLabel = 'No results',
    resultsLabel = defaultResults,
    ...input
  } = props;
  const made = useId();
  const listboxId = `${made}-listbox`;
  const labelId = `${made}-label`;
  const optionId = (index: number) => `${made}-option-${index}`;

  const [own, setOwn] = useState(defaultValue ?? '');
  const [draft, setDraft] = useState<string | null>(null); // what is typed, until it is chosen or the field is left
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const element = useRef<HTMLInputElement | null>(null);

  const stored = field ? field.value : controlled !== undefined ? controlled : own;
  const selected = typeof stored === 'string' ? stored : '';
  const chosen = options.find((option) => option.value === selected);
  const shown = draft ?? chosen?.label ?? (allowCustom ? selected : '');

  const matches = filter === false ? options : options.filter((option) => (filter ?? defaultFilter)(option, draft ?? ''));
  const visible = matches.slice(0, limit);
  const expanded = open && visible.length > 0;
  const readOnly = input.readOnly || input.disabled;

  const commit = (next: string) => {
    if (field) field.setValue(next);
    else if (controlled === undefined) setOwn(next);
    onValueChange?.(next);
  };
  const choose = (option: ComboboxOption) => {
    if (option.disabled) return;
    commit(option.value);
    setDraft(null);
    setOpen(false);
    setActive(-1);
  };
  // The next option that can be chosen, from `from`, going `by` steps at a time and wrapping round.
  const next = (from: number, by: 1 | -1) => {
    for (let step = 1; step <= visible.length; step++) {
      const index = (((from + by * step) % visible.length) + visible.length) % visible.length;
      if (!visible[index]?.disabled) return index;
    }
    return -1;
  };

  useEffect(() => {
    if (expanded && active >= 0) document.getElementById(optionId(active))?.scrollIntoView?.({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the id is made from `made`, which never changes
  }, [active, expanded]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    input.onKeyDown?.(event);
    if (event.defaultPrevented || readOnly) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const from = expanded ? active : event.key === 'ArrowDown' ? -1 : 0;
      setActive(next(from, event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter' && expanded && active >= 0) {
      event.preventDefault(); // choosing, not submitting the form
      const option = visible[active];
      if (option) choose(option);
    } else if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  };

  const onBlur = (event: FocusEvent<HTMLInputElement>) => {
    input.onBlur?.(event);
    setOpen(false);
    setActive(-1);
    if (draft !== null) {
      // Text that is exactly an option's label counts as choosing it.
      const exact = options.find((option) => !option.disabled && option.label.toLocaleLowerCase() === draft.trim().toLocaleLowerCase());
      if (exact) commit(exact.value);
      setDraft(null);
    }
    field?.blur();
  };

  const status = open ? (matches.length === 0 ? emptyLabel : resultsLabel(Math.min(matches.length, limit))) : '';
  const valueName = field ? field.props.name : name;
  void form;
  return (
    <Field
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? input.id}
      errorId={field?.errorProps.id}
      labelId={labelId}
      required={input.required}
      disabled={input.disabled}
      readOnly={input.readOnly}
      className={className}
      classNames={classNames}
    >
      {(control) => (
        <span data-hl-part="combobox" className={classNames?.combobox}>
          {valueName && <input type="hidden" name={valueName} value={selected} />}
          <input
            data-hl-part="input"
            spellCheck={false}
            autoCapitalize="off"
            {...input}
            type="text"
            role="combobox"
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={listboxId}
            aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
            value={shown}
            onChange={(event) => {
              const text = event.target.value;
              setDraft(text);
              setOpen(true);
              setActive(-1);
              onInputChange?.(text);
              if (allowCustom || text === '') commit(text);
            }}
            onClick={(event) => {
              input.onClick?.(event);
              if (!readOnly) setOpen(true);
            }}
            onKeyDown={onKeyDown}
            onBlur={onBlur}
            ref={mergeRefs(element, field?.props.ref as never)}
            {...control}
            className={classNames?.input}
          />
          <span data-hl-part="popup" hidden={!open} className={classNames?.popup}>
            <ul
              id={listboxId}
              role="listbox"
              aria-labelledby={labelId}
              hidden={!expanded}
              data-hl-part="listbox"
              className={classNames?.listbox}
            >
              {expanded &&
                visible.map((option, index) => (
                  <li
                    key={option.value}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === active}
                    aria-disabled={option.disabled ? true : undefined}
                    data-hl-part="option"
                    data-active={index === active ? '' : undefined}
                    data-selected={option.value === selected ? '' : undefined}
                    className={classNames?.option}
                    // The input keeps focus: a click on an option must not blur it first.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(option)}
                  >
                    {option.label}
                  </li>
                ))}
            </ul>
            {matches.length === 0 && (
              <span data-hl-part="empty" aria-hidden="true" className={classNames?.empty}>
                {emptyLabel}
              </span>
            )}
          </span>
          <span role="status" data-hl-part="status" className={classNames?.status}>
            {status}
          </span>
        </span>
      )}
    </Field>
  );
}

/**
 * A text input with a list of options that narrows as the person types, following the ARIA
 * combobox pattern: arrow keys move through the list, Enter chooses, Escape closes, and the number
 * of results is announced. The value is the chosen option's `value`, or the text itself with `allowCustom`.
 *
 * <Combobox form={form} name="country" label="Country" options={[{ value: 'fr', label: 'France' }]} />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/combobox.md
 */
export function Combobox<T extends object>(props: ComboboxProps<T>) {
  return withBinding({ form: props.form, name: props.name } as Binding<T>, undefined, (field) => <ComboboxView props={props} field={field} />);
}
