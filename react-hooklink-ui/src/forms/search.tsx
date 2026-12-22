import { useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from 'react';
import { Field } from './Field';
import { chain, mergeRefs, withBinding, type Binding, type BoundField, type ClassNames } from './shared';
import type { TextFieldPart, TextFieldProps } from './text';

export type SearchFieldPart = TextFieldPart | 'search' | 'clear';
export type SearchFieldProps<T extends object> = Omit<TextFieldProps<T>, 'type' | 'classNames'> & {
  /** The name of the button that empties the field. Default: "Clear search". */
  clearLabel?: string;
  /** Called with the text when Enter is pressed. */
  onSearch?: (value: string) => void;
  classNames?: ClassNames<SearchFieldPart>;
};

/** Sets an input's value the way typing does, so that React's `onChange` runs for it. */
function typeInto(input: HTMLInputElement, text: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  set?.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function SearchView<T extends object>({ props, field }: { props: SearchFieldProps<T>; field: BoundField | undefined }) {
  const { form, name, label, hint, error, className, classNames, clearLabel = 'Clear search', onSearch, ...input } = props;
  const element = useRef<HTMLInputElement | null>(null);
  const [typed, setTyped] = useState(String(input.defaultValue ?? ''));
  const current = field ? String(field.props.value ?? '') : input.value !== undefined ? String(input.value) : typed;
  const editable = !input.disabled && !input.readOnly;
  const clear = () => {
    if (!element.current) return;
    typeInto(element.current, '');
    element.current.focus();
  };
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
        <span data-hl-part="search" className={classNames?.search}>
          <input
            data-hl-part="input"
            autoComplete="off"
            {...input}
            {...field?.props}
            type="search"
            name={field ? field.props.name : name}
            value={current}
            onChange={chain<[ChangeEvent<HTMLInputElement>]>(
              field?.props.onChange as never,
              (event) => setTyped(event.target.value),
              input.onChange,
            )}
            onBlur={chain<[FocusEvent<HTMLInputElement>]>(field?.props.onBlur as never, input.onBlur)}
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              input.onKeyDown?.(event);
              if (event.defaultPrevented) return;
              if (event.key === 'Enter') onSearch?.(event.currentTarget.value);
              if (event.key === 'Escape' && editable && current) {
                event.preventDefault();
                clear();
              }
            }}
            ref={mergeRefs(element, field?.props.ref as never)}
            {...control}
            className={classNames?.input}
          />
          {editable && current && (
            <button type="button" data-hl-part="clear" className={classNames?.clear} aria-label={clearLabel} onClick={clear}>
              <span aria-hidden="true">×</span>
            </button>
          )}
        </span>
      )}
    </Field>
  );
}

/**
 * A search input with a button that empties it. Escape empties it too, and Enter calls `onSearch`.
 * Wrap it in `<search>` (or `role="search"`) when it searches the whole site.
 *
 * <SearchField label="Search" onSearch={(text) => run(text)} />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/search.md
 */
export function SearchField<T extends object>(props: SearchFieldProps<T>) {
  return withBinding({ form: props.form, name: props.name } as Binding<T>, undefined, (field) => <SearchView props={props} field={field} />);
}
