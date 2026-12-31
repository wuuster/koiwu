import { useId, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Field, type FieldPart } from './Field';
import { mergeRefs, withBinding, type Binding, type BoundField, type ClassNames } from './shared';
import type { FieldChrome } from './text';

export interface FileRejection {
  file: File;
  /** `'type'` is not accepted, `'size'` is too big, `'count'` would be one file too many. */
  reason: 'type' | 'size' | 'count';
}

/**
 * 1536 becomes "1.5 KB".
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/filedrop.md
 */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return `${size >= 10 ? Math.round(size) : Math.round(size * 10) / 10} ${units[unit]}`;
}

/**
 * Whether a file fits an `accept` string such as `image/*,.pdf`, as the browser's own file picker reads it.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/filedrop.md
 */
export function matchesAccept(file: { name: string; type: string }, accept: string | undefined): boolean {
  const tokens = (accept ?? '').split(',').map((token) => token.trim().toLowerCase()).filter(Boolean);
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return tokens.some((token) =>
    token.startsWith('.') ? name.endsWith(token) : token.endsWith('/*') ? type.startsWith(token.slice(0, -1)) : type === token,
  );
}

const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

export type FileDropPart = FieldPart | 'dropzone' | 'button' | 'drop' | 'files' | 'file' | 'name' | 'size' | 'remove' | 'status';
export type FileDropProps<T extends object> = FieldChrome &
  Binding<T> & {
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
    formatReject?: (rejections: readonly FileRejection[], limits: { accept?: string; maxSize?: number; maxFiles?: number }) => string;
    classNames?: ClassNames<FileDropPart>;
  };

const defaultFilesLabel = (count: number) => (count === 0 ? 'No files selected' : count === 1 ? '1 file selected' : `${count} files selected`);

function defaultReject(rejections: readonly FileRejection[], limits: { accept?: string | undefined; maxSize?: number | undefined; maxFiles?: number | undefined }) {
  const first = rejections[0];
  if (!first) return '';
  const why =
    first.reason === 'type'
      ? 'is not an accepted type of file'
      : first.reason === 'size'
        ? `is larger than ${formatSize(limits.maxSize ?? 0)}`
        : `was not added: ${limits.maxFiles === undefined ? 'only one file is allowed' : `no more than ${limits.maxFiles} files`}`;
  const rest = rejections.length - 1;
  return `${first.file.name} ${why}${rest > 0 ? `, and ${rest} more ${rest === 1 ? 'file was' : 'files were'} not added` : ''}.`;
}

function FileDropView<T extends object>({ props, field }: { props: FileDropProps<T>; field: BoundField | undefined }) {
  const {
    label, hint, error, className, classNames, files: controlled, defaultFiles, onFilesChange, accept, multiple = false, maxSize, maxFiles,
    required, disabled, readOnly, id, onReject, buttonLabel = multiple ? 'Choose files' : 'Choose a file', dropLabel = multiple ? 'or drop files here' : 'or drop a file here',
    removeLabel = (file) => `Remove ${file.name}`, filesLabel = defaultFilesLabel, formatReject = defaultReject,
  } = props;
  const [own, setOwn] = useState<readonly File[]>(defaultFiles ?? []);
  const [dragging, setDragging] = useState(false);
  const [turnedAway, setTurnedAway] = useState('');
  const picker = useRef<HTMLInputElement | null>(null);
  const labelId = `${useId()}-label`;
  const button = useRef<HTMLButtonElement | null>(null);

  const current: readonly File[] = field ? (Array.isArray(field.value) ? (field.value as File[]) : []) : (controlled ?? own);
  const locked = disabled || readOnly;

  const commit = (next: File[]) => {
    if (field) field.setValue(next);
    else if (controlled === undefined) setOwn(next);
    onFilesChange?.(next);
  };

  const add = (candidates: File[]) => {
    if (locked || candidates.length === 0) return;
    const rejections: FileRejection[] = [];
    const accepted: File[] = [];
    for (const file of candidates) {
      if (!matchesAccept(file, accept)) rejections.push({ file, reason: 'type' });
      else if (maxSize !== undefined && file.size > maxSize) rejections.push({ file, reason: 'size' });
      else accepted.push(file);
    }
    // One file replaces the last one. Several are added to the ones already chosen, once each.
    const room = multiple ? (maxFiles ?? Infinity) : 1;
    const base = multiple ? current.filter((existing) => !accepted.some((file) => sameFile(file, existing))) : [];
    const merged = [...base, ...accepted];
    const kept = multiple ? merged.slice(0, room) : accepted.slice(0, 1);
    for (const file of multiple ? merged.slice(room) : accepted.slice(1)) rejections.push({ file, reason: 'count' });
    if (accepted.length > 0) commit(kept);
    setTurnedAway(rejections.length > 0 ? formatReject(rejections, { accept, maxSize, maxFiles }) : '');
    if (rejections.length > 0) onReject?.(rejections);
  };

  const remove = (index: number) => {
    commit(current.filter((_, at) => at !== index));
    setTurnedAway('');
    button.current?.focus(); // the button that was pressed is gone
  };

  const hasFiles = (event: DragEvent) => [...(event.dataTransfer?.types ?? [])].includes('Files');
  const message = field ? (field.error ?? turnedAway) : (error ?? turnedAway);
  return (
    <Field
      kind="group"
      labelId={labelId}
      label={label}
      hint={hint}
      error={message || undefined}
      id={field?.props.id ?? id}
      errorId={field?.errorProps.id}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      className={className}
      classNames={classNames}
    >
      {(control) => (
        <div
          data-hl-part="dropzone"
          data-dragging={dragging ? '' : undefined}
          className={classNames?.dropzone}
          onDragEnter={(event) => {
            if (locked || !hasFiles(event)) return;
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => {
            if (locked || !hasFiles(event)) return;
            event.preventDefault(); // without this the browser does not allow a drop
            event.dataTransfer.dropEffect = 'copy';
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(event) => {
            if (locked || !hasFiles(event)) return;
            event.preventDefault();
            setDragging(false);
            add([...event.dataTransfer.files]);
          }}
        >
          <input
            ref={picker}
            type="file"
            hidden
            aria-labelledby={labelId}
            multiple={multiple}
            accept={accept}
            tabIndex={-1}
            onChange={(event) => {
              add([...(event.target.files ?? [])]);
              event.target.value = ''; // so that choosing the same file again is a change
            }}
          />
          <button
            type="button"
            data-hl-part="button"
            id={control.id}
            // its own words, then the field's: "Choose a file, CSV file"
            aria-label={typeof label === 'string' && typeof buttonLabel === 'string' ? `${buttonLabel}, ${label}` : undefined}
            aria-labelledby={typeof label === 'string' && typeof buttonLabel === 'string' ? undefined : `${control.id} ${labelId}`}
            aria-invalid={control['aria-invalid']}
            aria-describedby={control['aria-describedby']}
            disabled={disabled}
            aria-disabled={readOnly ? true : undefined}
            className={classNames?.button}
            ref={mergeRefs(button, field?.props.ref as never)}
            onClick={() => !readOnly && picker.current?.click()}
            onBlur={field ? () => field.blur() : props.onBlur}
          >
            {buttonLabel}
          </button>
          <span data-hl-part="drop" aria-hidden="true" className={classNames?.drop}>
            {dropLabel}
          </span>
          {current.length > 0 && (
            <ul data-hl-part="files" className={classNames?.files}>
              {current.map((file, index) => (
                <li key={`${file.name}-${file.size}-${file.lastModified}`} data-hl-part="file" className={classNames?.file}>
                  <span data-hl-part="name" className={classNames?.name}>
                    {file.name}
                  </span>
                  <span data-hl-part="size" className={classNames?.size}>
                    {formatSize(file.size)}
                  </span>
                  {!locked && (
                    <button type="button" data-hl-part="remove" aria-label={removeLabel(file)} className={classNames?.remove} onClick={() => remove(index)}>
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <span role="status" data-hl-part="status" className={classNames?.status}>
            {current.length > 0 ? filesLabel(current.length) : ''}
          </span>
        </div>
      )}
    </Field>
  );
}

/**
 * Choose files with a button, or drop them on the area. The button is always there, so nobody has to
 * drag. Files that do not fit `accept`, `maxSize` or `maxFiles` are turned away with a message, and
 * the list of chosen files can be edited with its remove buttons. Bound to a form it holds a `File[]`.
 *
 * <FileDrop form={form} name="photos" label="Photos" accept="image/*" multiple maxSize={5_000_000} />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/filedrop.md
 */
export function FileDrop<T extends object>(props: FileDropProps<T>) {
  return withBinding({ form: props.form, name: props.name } as Binding<T>, undefined, (field) => <FileDropView props={props} field={field} />);
}
