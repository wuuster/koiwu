import { useState, type ChangeEvent, type FocusEvent, type InputHTMLAttributes } from 'react';
import { Field, type FieldPart } from './Field';
import { chain, withBinding, type Binding, type BoundField, type ClassNames } from './shared';
import type { FieldChrome } from './text';

export type SliderPart = FieldPart | 'input' | 'slider' | 'output';
export type SliderProps<T extends object> = FieldChrome &
  Binding<T> &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size' | 'value' | 'defaultValue' | 'min' | 'max' | 'step'> & {
    /** The number, for use without a form. */
    value?: number;
    defaultValue?: number;
    onValueChange?: (value: number) => void;
    /** Default 0. */
    min?: number;
    /** Default 100. */
    max?: number;
    /** Default 1. */
    step?: number;
    /** How the number reads, aloud and on screen: `(n) => `${n}%``. */
    formatValue?: (value: number) => string;
    /** Show the number beside the slider. Default `true`. */
    showValue?: boolean;
    classNames?: ClassNames<SliderPart>;
  };

function SliderView<T extends object>({ props, field }: { props: SliderProps<T>; field: BoundField | undefined }) {
  const { form, name, label, hint, error, className, classNames, value: controlled, defaultValue, onValueChange, min = 0, max = 100, step = 1, formatValue, showValue = true, ...input } = props;
  const [own, setOwn] = useState(defaultValue ?? min);
  const fromField = field ? Number(field.value) : NaN;
  const raw = field ? fromField : (controlled ?? own);
  const value = Number.isFinite(raw) ? Math.min(max, Math.max(min, raw)) : min;
  const text = formatValue ? formatValue(value) : String(value);
  void form;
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
        <span data-hl-part="slider" className={classNames?.slider}>
          <input
            data-hl-part="input"
            {...input}
            type="range"
            name={field ? field.props.name : name}
            min={min}
            max={max}
            step={step}
            value={value}
            aria-valuetext={formatValue ? text : undefined}
            onChange={chain<[ChangeEvent<HTMLInputElement>]>(
              (event) => {
                const next = event.target.valueAsNumber;
                if (field) field.setValue(next);
                else if (controlled === undefined) setOwn(next);
                onValueChange?.(next);
              },
              input.onChange,
            )}
            onBlur={chain<[FocusEvent<HTMLInputElement>]>(field ? () => field.blur() : undefined, input.onBlur)}
            ref={field?.props.ref as never}
            {...control}
            // A range is never "required" in HTML's sense: it always has a value.
            required={undefined}
            className={classNames?.input}
          />
          {showValue && (
            // The slider already says its value; this is for the eyes, so it is not read a second time.
            <output data-hl-part="output" htmlFor={control.id} aria-hidden="true" className={classNames?.output}>
              {text}
            </output>
          )}
        </span>
      )}
    </Field>
  );
}

/**
 * A slider for a number in a range, with the browser's own keyboard behaviour (arrows, Page keys,
 * Home and End, and the reverse direction in right-to-left pages). Bound to a form it holds a number.
 *
 * <Slider form={form} name="volume" label="Volume" min={0} max={10} />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/slider.md
 */
export function Slider<T extends object>(props: SliderProps<T>) {
  return withBinding({ form: props.form, name: props.name } as Binding<T>, undefined, (field) => <SliderView props={props} field={field} />);
}
