<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# FileDrop

A real `<button>` (always there, so nobody has to drag) next to an area that takes dropped files. Files are held
as a `File[]`; with `multiple`, new files are added to the ones already chosen (the same file is not added twice),
and without it a new file replaces the old. Each file is listed with its size and a remove button, and focus goes
back to the choose button after one is removed.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { FileDrop } from '@koiwu/react-hooklink-ui/forms';

export function Photos() {
  const form = useForm<{ photos: File[] }>({ initialValues: { photos: [] }, onSubmit: () => {} });
  return (
    <form {...form.formProps}>
      <FileDrop form={form} name="photos" label="Photos" accept="image/*" multiple maxSize={5_000_000} maxFiles={4} hint="PNG or JPG, up to 5 MB each" />
    </form>
  );
}
```

`accept`, `maxSize` and `maxFiles` turn files away with a message (and `onReject`, for your own handling); the
message words are `formatReject`, `buttonLabel`, `dropLabel`, `removeLabel` and `filesLabel`, so it can be
translated. **This checks files for the person's benefit, not for your security**: a browser can be made to send
anything, so check type and size again on the server. Files are compared by identity (the same `File` object), so the field counts as
changed whenever it holds different `File` objects than it started with.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function FileDrop<T extends object>(props: FileDropProps<T>): ReactNode

function formatSize(bytes: number): string

function matchesAccept(file: {
    name: string;
    type: string;
}, accept: string | undefined): boolean

type FileDropProps<T extends object> = FieldChrome & Binding<T> & {
    /** The files, for use without a form. */
    files?: readonly File[];
    defaultFiles?: readonly File[];
    onFilesChange?: (files: File[]) => void;
    /** What the browser's picker offers, and what a drop is held to: `image/*,.pdf`. */
    accept?: string;
    /** Allow more than one file. New files are added to the ones already chosen. */
    multiple?: boolean;
    /** The largest a file can be, in bytes. */
    maxSize?: number;
    /** The most files, with `multiple`. */
    maxFiles?: number;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    id?: string;
    onBlur?: () => void;
    /** Called with the files that were turned away and why. */
    onReject?: (rejections: FileRejection[]) => void;
    /** The button's name. Default: "Choose files", or "Choose a file". */
    buttonLabel?: string;
    /** Beside the button. Default: "or drop files here". */
    dropLabel?: ReactNode;
    /** Default: "Remove photo.png". */
    removeLabel?: (file: File) => string;
    /** Announced when the list changes. Default: "2 files selected". */
    filesLabel?: (count: number) => string;
    /** The message for files that were turned away. */
    formatReject?: (rejections: readonly FileRejection[], limits: {
        accept?: string;
        maxSize?: number;
        maxFiles?: number;
    }) => string;
    classNames?: ClassNames<FileDropPart>;
}

interface FieldChrome {
    label: ReactNode;
    hint?: ReactNode;
    /** The message to show. With a `form`, the form's own message for the field is used instead. */
    error?: ReactNode;
    className?: string;
}

type Binding<T extends object> = {
    form: Form<T>;
    name: Path<T>;
} | {
    form?: undefined;
    name?: string;
}

interface FileRejection {
    file: File;
    /** `'type'` is not accepted, `'size'` is too big, `'count'` would be one file too many. */
    reason: 'type' | 'size' | 'count';
}

type ClassNames<Part extends string> = Partial<Record<Part, string>>

type FileDropPart = FieldPart | 'dropzone' | 'button' | 'drop' | 'files' | 'file' | 'name' | 'size' | 'remove' | 'status'
```
