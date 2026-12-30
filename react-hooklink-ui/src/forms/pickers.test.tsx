import { useForm } from '@koiwu/react-hooklink';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Combobox, FileDrop, formatSize, matchesAccept, type ComboboxOption } from './index';

const settle = () => act(async () => {});
const countries: ComboboxOption[] = [
  { value: 'fr', label: 'France' },
  { value: 'de', label: 'Germany' },
  { value: 'gr', label: 'Greece', disabled: true },
  { value: 'jp', label: 'Japan' },
];
const key = (element: HTMLElement, name: string) => fireEvent.keyDown(element, { key: name });
const optionsShown = () => screen.queryAllByRole('option').map((option) => option.textContent);

describe('Combobox', () => {
  it('follows the ARIA combobox pattern: a combobox that controls a named listbox', () => {
    render(<Combobox label="Country" options={countries} />);
    const input = screen.getByRole('combobox', { name: 'Country' }) as HTMLInputElement;
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    expect(input.autocomplete).toBe('off');
    const listboxId = input.getAttribute('aria-controls') as string;
    const listbox = document.getElementById(listboxId) as HTMLElement;
    expect(listbox.getAttribute('role')).toBe('listbox');
    expect(listbox.hidden).toBe(true);
    expect(listbox.getAttribute('aria-labelledby')).toBe(document.querySelector('[data-hl-part="label"]')?.id);
    expect(input.hasAttribute('aria-activedescendant')).toBe(false);
  });

  it('opens when clicked, with every option, and says how many', () => {
    render(<Combobox label="Country" options={countries} />);
    const input = screen.getByRole('combobox');
    fireEvent.click(input);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(optionsShown()).toEqual(['France', 'Germany', 'Greece', 'Japan']);
    expect(screen.getByRole('status').textContent).toBe('4 results');
    expect(screen.getByRole('option', { name: 'Greece' }).getAttribute('aria-disabled')).toBe('true');
  });

  it('narrows as the person types, and tells the number', () => {
    const onInputChange = vi.fn();
    render(<Combobox label="Country" options={countries} onInputChange={onInputChange} />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'ge' } });
    expect(optionsShown()).toEqual(['Germany']);
    expect(screen.getByRole('status').textContent).toBe('1 result');
    expect(onInputChange).toHaveBeenCalledWith('ge');
    fireEvent.change(input, { target: { value: 'GR' } });
    expect(optionsShown()).toEqual(['Greece']); // case is ignored
  });

  it('says so when nothing matches, and closes the list', () => {
    render(<Combobox label="Country" options={countries} emptyLabel="Nothing found" />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('status').textContent).toBe('Nothing found');
    expect(document.querySelector('[data-hl-part="empty"]')?.textContent).toBe('Nothing found');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  it('moves through the options with the arrow keys, skipping disabled ones and wrapping', () => {
    render(<Combobox label="Country" options={countries} />);
    const input = screen.getByRole('combobox');
    const active = () => document.getElementById(input.getAttribute('aria-activedescendant') ?? '')?.textContent;
    key(input, 'ArrowDown'); // opens and goes to the first
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(active()).toBe('France');
    key(input, 'ArrowDown');
    expect(active()).toBe('Germany');
    key(input, 'ArrowDown');
    expect(active()).toBe('Japan'); // Greece is disabled
    key(input, 'ArrowDown');
    expect(active()).toBe('France'); // wraps
    key(input, 'ArrowUp');
    expect(active()).toBe('Japan');
    expect(screen.getByRole('option', { name: 'Japan' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('option', { name: 'France' }).getAttribute('aria-selected')).toBe('false');
  });

  it('opens at the last option with ArrowUp', () => {
    render(<Combobox label="Country" options={countries} />);
    const input = screen.getByRole('combobox');
    key(input, 'ArrowUp');
    expect(document.getElementById(input.getAttribute('aria-activedescendant') ?? '')?.textContent).toBe('Japan');
  });

  it('Enter chooses the active option without submitting the form, and shows its label', () => {
    const onValueChange = vi.fn();
    const onSubmit = vi.fn((event) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Combobox label="Country" options={countries} onValueChange={onValueChange} name="country" />
      </form>,
    );
    const input = screen.getByRole('combobox') as HTMLInputElement;
    key(input, 'ArrowDown');
    key(input, 'ArrowDown');
    expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false); // default prevented: no submit
    expect(onValueChange).toHaveBeenCalledWith('de');
    expect(input.value).toBe('Germany');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect((document.querySelector('input[type="hidden"]') as HTMLInputElement).value).toBe('de');
    expect((document.querySelector('input[type="hidden"]') as HTMLInputElement).name).toBe('country');
    // With the list closed, Enter is the form's.
    expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(true);
  });

  it('Escape closes the list and keeps the text', () => {
    render(<Combobox label="Country" options={countries} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'ja' } });
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(fireEvent.keyDown(input, { key: 'Escape' })).toBe(false);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.value).toBe('ja');
    expect(fireEvent.keyDown(input, { key: 'Escape' })).toBe(true); // nothing to close: left for a dialog
  });

  it('a click on an option chooses it and keeps focus in the input', () => {
    const onValueChange = vi.fn();
    render(<Combobox label="Country" options={countries} onValueChange={onValueChange} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    input.focus();
    fireEvent.click(input);
    const japan = screen.getByRole('option', { name: 'Japan' });
    expect(fireEvent.mouseDown(japan)).toBe(false); // so the input does not lose focus
    fireEvent.click(japan);
    expect(onValueChange).toHaveBeenCalledWith('jp');
    expect(input.value).toBe('Japan');
    expect(document.activeElement).toBe(input);
    fireEvent.click(input);
    fireEvent.click(screen.getByRole('option', { name: 'Greece' }));
    expect(onValueChange).toHaveBeenCalledTimes(1); // a disabled option cannot be chosen
  });

  it('when left, text that is exactly an option counts as choosing it; any other text goes back', () => {
    const onValueChange = vi.fn();
    render(<Combobox label="Country" options={countries} defaultValue="fr" onValueChange={onValueChange} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    expect(input.value).toBe('France');
    fireEvent.change(input, { target: { value: 'japan' } });
    fireEvent.blur(input);
    expect(onValueChange).toHaveBeenLastCalledWith('jp');
    expect(input.value).toBe('Japan');
    fireEvent.change(input, { target: { value: 'Jap' } });
    fireEvent.blur(input);
    expect(input.value).toBe('Japan'); // still the chosen one
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('emptying the text clears the value', () => {
    const onValueChange = vi.fn();
    render(<Combobox label="Country" options={countries} defaultValue="fr" onValueChange={onValueChange} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } });
    expect(onValueChange).toHaveBeenLastCalledWith('');
    fireEvent.blur(screen.getByRole('combobox'));
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('');
  });

  it('with allowCustom, the value is the text itself', () => {
    const onValueChange = vi.fn();
    render(<Combobox label="City" options={[{ value: 'p', label: 'Paris' }]} allowCustom onValueChange={onValueChange} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Lyon' } });
    expect(onValueChange).toHaveBeenLastCalledWith('Lyon');
    fireEvent.blur(input);
    expect(input.value).toBe('Lyon');
  });

  it('takes your own filter, or none for options that come from a server, and limits how many show', () => {
    const { rerender } = render(<Combobox label="C" options={countries} filter={(option, text) => option.value.startsWith(text)} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'j' } });
    expect(optionsShown()).toEqual(['Japan']);
    rerender(<Combobox label="C" options={countries} filter={false} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zzz' } });
    expect(optionsShown()).toHaveLength(4);
    rerender(<Combobox label="C" options={countries} filter={false} limit={2} />);
    expect(optionsShown()).toEqual(['France', 'Germany']);
    expect(screen.getByRole('status').textContent).toBe('2 results');
  });

  it('is controlled when given a value, and does not open when read only', () => {
    const { rerender } = render(<Combobox label="C" options={countries} value="de" onValueChange={() => {}} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    expect(input.value).toBe('Germany');
    rerender(<Combobox label="C" options={countries} value="jp" onValueChange={() => {}} />);
    expect(input.value).toBe('Japan');
    rerender(<Combobox label="C" options={countries} value="jp" readOnly />);
    fireEvent.click(input);
    key(input, 'ArrowDown');
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('bound to a form, holds the chosen value, shows its message and follows a reset', async () => {
    let form!: ReturnType<typeof useForm<{ country: string }>>;
    function Probe() {
      form = useForm<{ country: string }>({ initialValues: { country: 'fr' }, fields: { country: { validate: (v) => (v === 'jp' ? 'Not Japan' : undefined) } } });
      return <Combobox form={form} name="country" label="Country" options={countries} />;
    }
    render(<Probe />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    expect(input.value).toBe('France');
    fireEvent.change(input, { target: { value: 'jap' } });
    fireEvent.click(screen.getByRole('option', { name: 'Japan' }));
    expect(form.getValue('country')).toBe('jp');
    fireEvent.blur(input);
    await settle();
    expect(screen.getByText('Not Japan')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    await act(async () => form.reset());
    expect(input.value).toBe('France');
  });

  it('takes class names for its parts', () => {
    render(<Combobox label="C" options={countries} className="mine" classNames={{ root: 'r', input: 'i', popup: 'p', listbox: 'l', option: 'o' }} />);
    fireEvent.click(screen.getByRole('combobox'));
    expect(document.querySelector('[data-hl="field"]')?.className).toBe('mine r');
    expect(screen.getByRole('combobox').className).toBe('i');
    expect(document.querySelector('[data-hl-part="popup"]')?.className).toBe('p');
    expect(screen.getByRole('listbox').className).toBe('l');
    expect(screen.getAllByRole('option')[0]?.className).toBe('o');
  });
});

describe('formatSize and matchesAccept', () => {
  it('writes sizes for people', () => {
    expect(formatSize(0)).toBe('0 B');
    expect(formatSize(1023)).toBe('1023 B');
    expect(formatSize(1536)).toBe('1.5 KB');
    expect(formatSize(10 * 1024)).toBe('10 KB');
    expect(formatSize(5 * 1024 * 1024)).toBe('5 MB');
    expect(formatSize(3 * 1024 ** 3)).toBe('3 GB');
    expect(formatSize(5000 * 1024 ** 4)).toBe('5000 TB');
  });

  it('reads accept as the browser does: extensions, type groups and exact types', () => {
    const file = (name: string, type: string) => ({ name, type });
    expect(matchesAccept(file('a.png', 'image/png'), undefined)).toBe(true);
    expect(matchesAccept(file('a.png', 'image/png'), '')).toBe(true);
    expect(matchesAccept(file('a.png', 'image/png'), 'image/*')).toBe(true);
    expect(matchesAccept(file('a.pdf', 'application/pdf'), 'image/*')).toBe(false);
    expect(matchesAccept(file('a.PDF', ''), 'image/*, .pdf')).toBe(true);
    expect(matchesAccept(file('a.pdf', 'application/pdf'), 'application/pdf')).toBe(true);
    expect(matchesAccept(file('a.txt', 'text/plain'), 'application/pdf,.doc')).toBe(false);
  });
});

const png = (name = 'cat.png', size = 2048) => {
  const file = new File(['x'.repeat(size)], name, { type: 'image/png', lastModified: 1 });
  return file;
};
const picker = () => document.querySelector('input[type="file"]') as HTMLInputElement;
const choose = (...files: File[]) => fireEvent.change(picker(), { target: { files } });
const drop = (...files: File[]) => fireEvent.drop(document.querySelector('[data-hl-part="dropzone"]') as HTMLElement, { dataTransfer: { files, types: ['Files'] } });

describe('FileDrop', () => {
  it('gives the file input the label too, so the file field can be found by it', () => {
    render(<FileDrop label="CSV file" />);
    expect(screen.getByLabelText('CSV file', { selector: 'input' })).toBe(picker());
    // the button says its own words first, then the field's, so that either finds it
    expect(screen.getByRole('button', { name: 'Choose a file, CSV file' })).toBeTruthy();
  });

  it('is a labelled group with a button, so nobody has to drag', () => {
    render(<FileDrop label="Photo" hint="PNG or JPG" />);
    const group = screen.getByRole('group', { name: 'Photo' });
    const button = within(group).getByRole('button', { name: /^Choose a file/ });
    expect(button.getAttribute('type')).toBe('button');
    expect(picker().hidden).toBe(true);
    expect(picker().multiple).toBe(false);
    expect(screen.getByText('or drop a file here').getAttribute('aria-hidden')).toBe('true');
    expect(button.getAttribute('aria-describedby')).toBeTruthy();
    const click = vi.spyOn(picker(), 'click');
    fireEvent.click(button);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('says files, plural, when several are allowed, and passes accept to the picker', () => {
    render(<FileDrop label="Photos" multiple accept="image/*" />);
    expect(screen.getByRole('button', { name: /^Choose files/ })).toBeTruthy();
    expect(screen.getByText('or drop files here')).toBeTruthy();
    expect(picker().multiple).toBe(true);
    expect(picker().accept).toBe('image/*');
  });

  it('lists a chosen file with its size and a button to remove it, and announces it', () => {
    const onFilesChange = vi.fn();
    render(<FileDrop label="Photo" onFilesChange={onFilesChange} />);
    choose(png('cat.png', 1536));
    expect(onFilesChange).toHaveBeenLastCalledWith([expect.objectContaining({ name: 'cat.png' })]);
    expect(screen.getByText('cat.png')).toBeTruthy();
    expect(screen.getByText('1.5 KB')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('1 file selected');
    expect(picker().value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Remove cat.png' }));
    expect(screen.queryByText('cat.png')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('');
    expect(onFilesChange).toHaveBeenLastCalledWith([]);
  });

  it('after removing a file, focus goes to the choose button rather than being lost', () => {
    render(<FileDrop label="Photos" multiple />);
    choose(png('a.png'), png('b.png'));
    const remove = screen.getByRole('button', { name: 'Remove a.png' });
    remove.focus();
    fireEvent.click(remove);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Choose files/ }));
  });

  it('a single file replaces the last one', () => {
    render(<FileDrop label="Photo" />);
    choose(png('one.png'));
    choose(png('two.png'));
    expect(screen.queryByText('one.png')).toBeNull();
    expect(screen.getByText('two.png')).toBeTruthy();
  });

  it('several files are added to the ones already chosen, once each', () => {
    render(<FileDrop label="Photos" multiple />);
    choose(png('a.png'), png('b.png'));
    choose(png('b.png'), png('c.png'));
    expect(screen.getAllByRole('listitem').map((item) => item.querySelector('[data-hl-part="name"]')?.textContent)).toEqual(['a.png', 'b.png', 'c.png']);
    expect(screen.getByRole('status').textContent).toBe('3 files selected');
  });

  it('takes dropped files, and shows the drag state while files are over it', () => {
    render(<FileDrop label="Photo" />);
    const zone = document.querySelector('[data-hl-part="dropzone"]') as HTMLElement;
    fireEvent.dragEnter(zone, { dataTransfer: { types: ['Files'] } });
    expect(zone.hasAttribute('data-dragging')).toBe(true);
    fireEvent.dragLeave(zone, { relatedTarget: document.body });
    expect(zone.hasAttribute('data-dragging')).toBe(false);
    fireEvent.dragEnter(zone, { dataTransfer: { types: ['Files'] } });
    expect(fireEvent.dragOver(zone, { dataTransfer: { types: ['Files'] } })).toBe(false); // allows the drop
    drop(png('dropped.png'));
    expect(zone.hasAttribute('data-dragging')).toBe(false);
    expect(screen.getByText('dropped.png')).toBeTruthy();
  });

  it('ignores drags that are not files, such as text, and a drop when disabled or read only', () => {
    const { rerender } = render(<FileDrop label="Photo" />);
    const zone = document.querySelector('[data-hl-part="dropzone"]') as HTMLElement;
    fireEvent.dragEnter(zone, { dataTransfer: { types: ['text/plain'] } });
    expect(zone.hasAttribute('data-dragging')).toBe(false);
    expect(fireEvent.dragOver(zone, { dataTransfer: { types: ['text/plain'] } })).toBe(true);
    rerender(<FileDrop label="Photo" readOnly defaultFiles={[png('kept.png')]} />);
    drop(png('new.png'));
    expect(screen.queryByText('new.png')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove kept.png' })).toBeNull(); // cannot be edited
    fireEvent.click(screen.getByRole('button', { name: /^Choose a file/ }));
    rerender(<FileDrop label="Photo" disabled />);
    expect((screen.getByRole('button', { name: /^Choose a file/ }) as HTMLButtonElement).disabled).toBe(true);
    drop(png('new.png'));
    expect(screen.queryByText('new.png')).toBeNull();
  });

  it('turns away files of the wrong type or too big, says why, and tells you', () => {
    const onReject = vi.fn();
    render(<FileDrop label="Photos" multiple accept="image/*" maxSize={3000} onReject={onReject} />);
    choose(png('ok.png', 100), new File(['x'], 'doc.pdf', { type: 'application/pdf' }), png('huge.png', 5000));
    expect(screen.getByText('ok.png')).toBeTruthy();
    expect(screen.queryByText('doc.pdf')).toBeNull();
    expect(onReject).toHaveBeenCalledWith([
      expect.objectContaining({ reason: 'type', file: expect.objectContaining({ name: 'doc.pdf' }) }),
      expect.objectContaining({ reason: 'size', file: expect.objectContaining({ name: 'huge.png' }) }),
    ]);
    expect(document.querySelector('[data-hl-part="error"]')?.textContent).toBe('doc.pdf is not an accepted type of file, and 1 more file was not added.');
    // The message goes away with the next good choice.
    choose(png('next.png', 10));
    expect(document.querySelector('[data-hl-part="error"]')?.textContent).toBe('');
  });

  it('says how big a file may be, and how many files there may be', () => {
    render(<FileDrop label="Photos" multiple maxSize={2048} maxFiles={2} />);
    choose(png('big.png', 4096));
    expect(document.querySelector('[data-hl-part="error"]')?.textContent).toBe('big.png is larger than 2 KB.');
    choose(png('a.png', 1), png('b.png', 1), png('c.png', 1));
    expect(screen.queryByText('c.png')).toBeNull();
    expect(document.querySelector('[data-hl-part="error"]')?.textContent).toBe('c.png was not added: no more than 2 files.');
  });

  it('a single-file drop of several files keeps the first and says the rest were not added', () => {
    render(<FileDrop label="Photo" />);
    drop(png('first.png'), png('second.png'));
    expect(screen.getByText('first.png')).toBeTruthy();
    expect(screen.queryByText('second.png')).toBeNull();
    expect(document.querySelector('[data-hl-part="error"]')?.textContent).toBe('second.png was not added: only one file is allowed.');
  });

  it('takes its words and its message from props', () => {
    render(
      <FileDrop
        label="Photo"
        accept=".png"
        buttonLabel="Parcourir"
        dropLabel="ou déposez ici"
        removeLabel={(file) => `Retirer ${file.name}`}
        filesLabel={(n) => `${n} fichier`}
        formatReject={(rejections) => `Refusé : ${rejections.length}`}
      />,
    );
    drop(new File(['x'], 'a.gif', { type: 'image/gif' }));
    expect(document.querySelector('[data-hl-part="error"]')?.textContent).toBe('Refusé : 1');
    choose(png('ok.png'));
    expect(screen.getByRole('button', { name: 'Parcourir, Photo' })).toBeTruthy();
    expect(screen.getByText('ou déposez ici')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retirer ok.png' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('1 fichier');
  });

  it('is controlled when given files, and shows an error you pass', () => {
    const onFilesChange = vi.fn();
    render(<FileDrop label="Photo" files={[png('given.png')]} onFilesChange={onFilesChange} error="Add a photo" />);
    expect(screen.getByText('given.png')).toBeTruthy();
    expect(screen.getByText('Add a photo')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Choose a file/ }).getAttribute('aria-invalid')).toBe('true');
    choose(png('new.png'));
    expect(onFilesChange).toHaveBeenCalled();
    expect(screen.queryByText('new.png')).toBeNull(); // the parent has not changed the list
  });

  it('bound to a form, holds a list of files, shows the form’s message and follows a reset', async () => {
    let form!: ReturnType<typeof useForm<{ photos: File[] }>>;
    function Probe() {
      form = useForm<{ photos: File[] }>({
        initialValues: { photos: [] },
        fields: { photos: { validate: (v) => ((v as File[]).length > 0 ? undefined : 'Add a photo') } },
        onSubmit: () => {},
      });
      return (
        <form {...form.formProps}>
          <FileDrop form={form} name="photos" label="Photos" multiple required />
          <button type="submit">Send</button>
        </form>
      );
    }
    render(<Probe />);
    await act(async () => void fireEvent.click(screen.getByText('Send')));
    await settle();
    expect(screen.getByText('Add a photo')).toBeTruthy();
    // The summary links and failed-submit focus both reach the button.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Choose files/ }));
    choose(png('a.png'));
    await settle();
    expect(form.getValue('photos')).toHaveLength(1);
    expect(screen.queryByText('Add a photo')).toBeNull();
    await act(async () => form.reset());
    expect(screen.queryByText('a.png')).toBeNull();
  });
});
