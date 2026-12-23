import { useSyncExternalStore } from 'react';
import type { Path, PathValue } from './formPath';
import type { Form } from './useForm';

/**
 * Reads a form's values and renders again when they change. Give it a path to watch one
 * field, and it renders again for that field alone; give it nothing to watch every value.
 *
 * const country = useWatch(form, 'address.country');
 *
 * @example
 * ```tsx
 * import { useForm, useWatch } from '@koiwu/react-hooklink';
 *
 * export function Greeting() {
 *   const form = useForm({ initialValues: { name: '' } });
 *   const name = useWatch(form, 'name');
 *
 *   return (
 *     <>
 *       <input aria-label="Name" {...form.field('name')} />
 *       <p>{name ? `Hello, ${name}` : 'Type your name'}</p>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useWatch.md
 */
export function useWatch<Input extends object>(form: Form<Input>): Input;
export function useWatch<Input extends object, P extends Path<Input>>(form: Form<Input>, path: P): PathValue<Input, P>;
export function useWatch<Input extends object>(form: Form<Input>, path?: string): unknown {
  const { store } = form;
  const version = () => (path === undefined ? store.allValuesVersion() : store.valueVersion(path));
  useSyncExternalStore(store.subscribe, version, version);
  return path === undefined ? store.getValues() : store.getValue(path);
}
