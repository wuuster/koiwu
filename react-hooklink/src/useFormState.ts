import { useSyncExternalStore } from 'react';
import type { Form } from './useForm';

export interface FormState {
  /** The messages by field path. */
  errors: Readonly<Record<string, string>>;
  submitting: boolean;
  submitCount: number;
  formError: string | undefined;
  droppedErrors: number;
  submitError: unknown;
}

/**
 * The form-wide state, for a component that shows it (a submit button, a list of problems)
 * without rendering the form itself. It renders again when a message or the submit state
 * changes, and not when a value changes.
 *
 * const { submitting } = useFormState(form);
 *
 * @example
 * ```tsx
 * import { useFormState, type Form } from '@koiwu/react-hooklink';
 *
 * export function SubmitStatus({ form }: { form: Form<{ email: string }> }) {
 *   const { submitting, errors } = useFormState(form);
 *   const count = Object.keys(errors).length;
 *
 *   return <p aria-live="polite">{submitting ? 'Sending…' : count > 0 ? `${count} problems to fix` : ''}</p>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useFormState.md
 */
export function useFormState<Input extends object>(form: Form<Input>): FormState {
  const { store } = form;
  const version = () => store.metaVersion() + store.errorsVersion();
  useSyncExternalStore(store.subscribe, version, version);
  const meta = store.getMeta();
  return {
    errors: store.getErrors(),
    submitting: meta.submitting,
    submitCount: meta.submitCount,
    formError: meta.formError,
    droppedErrors: meta.droppedErrors,
    submitError: meta.submitError,
  };
}
