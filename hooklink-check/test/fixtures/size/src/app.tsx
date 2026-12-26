// What hooklink size measures: two hooks from the main entry, one from its own path, and a type that adds nothing.
import { useDebounce, useLocalStorage as useSaved } from '@koiwu/react-hooklink';
import { useBoolean } from '@koiwu/react-hooklink/useBoolean';
import type { Form } from '@koiwu/react-hooklink';

export function useSearch(query: string, form?: Form<{ q: string }>) {
  const [open, toggle] = useBoolean();
  const [saved] = useSaved('q', '');
  return { query: useDebounce(query, 300), open, toggle, saved, form };
}
