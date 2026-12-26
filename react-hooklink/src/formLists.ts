// The edits useFieldArray makes to a list in a form. Internal. They live here, not in the form's store, so that a
// form with no list doesn't carry them. Each one moves the item keys with the items, so messages follow their items.
import type { FormStore } from './formStore';

export function listOps(store: Pick<FormStore, 'editList' | 'newKey' | 'dropUnder'>, path: string) {
  const edit = store.editList;
  const inRange = (index: number, length: number) => index >= 0 && index < length;
  return {
    append: (value: unknown) => edit(path, (items, keys) => (items.push(value), keys.push(store.newKey()))),
    prepend: (value: unknown) => edit(path, (items, keys) => (items.unshift(value), keys.unshift(store.newKey()))),
    insert: (index: number, value: unknown) =>
      edit(path, (items, keys) => {
        const at = Math.max(0, Math.min(index, items.length));
        items.splice(at, 0, value);
        keys.splice(at, 0, store.newKey());
      }),
    remove: (index: number) =>
      edit(path, (items, keys, arrayId) => {
        if (!inRange(index, items.length)) return;
        items.splice(index, 1);
        const [gone] = keys.splice(index, 1);
        store.dropUnder(`${arrayId}[${gone}]`, true);
      }),
    move: (from: number, to: number) =>
      edit(path, (items, keys) => {
        if (!(inRange(from, items.length) && inRange(to, items.length))) return;
        items.splice(to, 0, ...items.splice(from, 1));
        keys.splice(to, 0, ...keys.splice(from, 1));
      }),
    swap: (a: number, b: number) =>
      edit(path, (items, keys) => {
        if (!(inRange(a, items.length) && inRange(b, items.length))) return;
        [items[a], items[b]] = [items[b], items[a]];
        [keys[a], keys[b]] = [keys[b] as string, keys[a] as string];
      }),
    replace: (next: readonly unknown[]) =>
      edit(path, (items, keys, arrayId) => {
        store.dropUnder(arrayId, false);
        items.length = 0;
        items.push(...next);
        keys.length = 0; // new items, new identities
      }),
  };
}
