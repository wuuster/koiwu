/// <reference types="node" />
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createInlineSource } from '@koiwu/react-hooklink-data/engine';
import { useDataSource, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { File as NodeFile } from 'node:buffer';
import { useMemo } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type DataTableProps } from './DataTable';
import { DataFilters } from './filters';

const header = 'id,name,amount,active\n';
const makeCsv = (rows: number) => header + Array.from({ length: rows }, (_, i) => `${i + 1},Name ${String(i + 1).padStart(3, '0')},${((i * 37) % 1000) / 10 + 0.05 > 0 ? (((i * 37) % 1000) / 10).toFixed(2) : '0.00'},${i % 2 === 0 ? 'true' : 'false'}`).join('\n') + '\n';

type Props = Partial<Omit<DataTableProps, 'data'>> & { csv?: string; fileName?: string; noFile?: boolean };

function Harness({ csv = makeCsv(120), fileName = 'orders.csv', noFile, ...table }: Props) {
  const files = useMemo(() => (noFile ? [] : [new NodeFile([csv], fileName) as unknown as File]), [csv, fileName, noFile]);
  const data = useDataSource(files, { create: createInlineSource, columns: { id: 'integer', amount: { type: 'decimal', scale: 2 }, active: 'boolean' } });
  return <DataTable data={data} label="Orders" {...table} />;
}

const rowsOf = () => within(screen.getByRole('table')).getAllByRole('row').filter((row) => row.closest('tbody') && !row.hasAttribute('data-placeholder'));
const cellsOf = (row: HTMLElement) => within(row).getAllByRole('cell').map((c) => c.textContent ?? '');
// The first rows show while the file is still being read, with Export and other actions disabled, so a
// click made then does nothing. Ready means the table is no longer busy.
const ready = async () => {
  await screen.findByRole('cell', { name: '1' });
  await waitFor(() => expect(document.querySelector('[data-hl="table"]')!.hasAttribute('data-busy')).toBe(false), { timeout: 10_000 });
};
const column = (n: number) => rowsOf().map((r) => cellsOf(r)[n]);
const part = (name: string, extra = '') => document.querySelector<HTMLElement>(`[data-hl-part="${name}"]${extra}`);
const countText = () => part('count')?.textContent;
const editorError = async () => {
  await waitFor(() => expect(part('editor-error')).toBeTruthy());
  return part('editor-error')!;
};
const live = () => [...document.querySelectorAll('[data-hooklink-live]')].map((e) => e.textContent).join(' | ');

describe('the table shows a file', () => {
  it('draws a page of rows with the sizes a screen reader needs', async () => {
    render(<Harness />);
    await ready();
    const table = screen.getByRole('table', { name: 'Orders' });
    expect(rowsOf()).toHaveLength(50);
    expect(table.getAttribute('aria-rowcount')).toBe('121'); // 120 rows and the header
    expect(table.getAttribute('aria-colcount')).toBe('4');
    expect(rowsOf()[0]!.getAttribute('aria-rowindex')).toBe('2');
    expect(cellsOf(rowsOf()[2]!)).toEqual(['3', 'Name 003', '7.40', 'true']);
    expect(countText()).toBe('120 rows');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['id', 'name', 'amount', 'active']);
  });

  it('numbers are aligned by their type, and everything is read as the text it was', async () => {
    render(<Harness csv={'id,amount\n1,0012.50\n2,1e3\n'} />);
    // The text can show before the column's type is known, so wait for the finished cell.
    await waitFor(() => expect(screen.getByText('0012.50').getAttribute('data-align')).toBe('end'), { timeout: 10_000 }); // a decimal column, and the text is exactly as written
  });

  it('pages: next, previous, a number, the size of a page, and says which page it is on', async () => {
    render(<Harness />);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    await screen.findByRole('cell', { name: '51' });
    expect(rowsOf()).toHaveLength(50);
    expect(live()).toContain('Page 2 of 3');
    fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: '100' } });
    await screen.findByRole('cell', { name: '100' });
    expect(rowsOf()).toHaveLength(100);
    expect(screen.queryByRole('button', { name: 'Page 3' })).toBeNull();
  });

  it('sorts when a heading is pressed, and says so; shift adds a second sort', async () => {
    render(<Harness />);
    await ready();
    const amount = screen.getByRole('button', { name: /amount/ });
    fireEvent.click(amount);
    await waitFor(() => expect(screen.getByRole('columnheader', { name: /amount/ }).getAttribute('aria-sort')).toBe('ascending'));
    await waitFor(() => expect(column(2)[0]).toBe('0.00'));
    fireEvent.click(amount);
    await waitFor(() => expect(column(2)[0]).toBe('99.90'));
    expect(screen.getByRole('columnheader', { name: /amount/ }).getAttribute('aria-sort')).toBe('descending');
    await waitFor(() => expect(live()).toContain('Sorted by amount, descending'), { timeout: 3000 });
    fireEvent.click(screen.getByRole('button', { name: /active/ }), { shiftKey: true });
    await waitFor(() => expect(screen.getByRole('columnheader', { name: /active/ }).getAttribute('aria-sort')).toBe('ascending'));
    expect(screen.getByRole('columnheader', { name: /amount/ }).getAttribute('aria-sort')).toBe('descending');
  });
});

describe('finding rows', () => {
  it('searches every column after a pause, and says how many rows it found', async () => {
    render(<Harness />);
    await ready();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'Name 007' } });
    await waitFor(() => expect(rowsOf()).toHaveLength(1), { timeout: 3000 });
    expect(cellsOf(rowsOf()[0]!)[1]).toBe('Name 007');
    expect(countText()).toBe('1 of 120 rows');
    await waitFor(() => expect(live()).toContain('1 of 120 rows'), { timeout: 3000 });
  });

  it('filters by a column in the way its type allows, and clears', async () => {
    render(<Harness />);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const operator = screen.getByLabelText('amount: filter');
    await waitFor(() => expect(within(operator).getAllByRole('option').map((o) => o.textContent)).toContain('between'));
    fireEvent.change(operator, { target: { value: 'gte' } });
    fireEvent.change(screen.getByLabelText('amount: value'), { target: { value: '90' } });
    await waitFor(() => expect(countText()).toMatch(/of 120 rows/), { timeout: 3000 });
    await waitFor(() => expect(column(2).filter((v) => !(Number(v) >= 90))).toEqual([]));
    fireEvent.click(screen.getByRole('button', { name: 'Clear the amount filter' }));
    await waitFor(() => expect(countText()).toBe('120 rows'), { timeout: 3000 });
  });

  it('a boolean column offers true and false, and a filter that matches nothing says so and offers to clear', async () => {
    render(<Harness />);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const operator = screen.getByLabelText('active: filter');
    // the column's type is known once it has been read, which can be after the first rows are shown
    await waitFor(() => expect(within(operator).getAllByRole('option').map((o) => o.textContent)).toEqual(['is true', 'is false', 'is empty', 'is not empty']));
    fireEvent.change(screen.getByLabelText('name: value'), { target: { value: 'zzz' } });
    await screen.findByText('No rows match.', undefined, { timeout: 3000 });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await screen.findByRole('cell', { name: 'Name 001' }, { timeout: 3000 });
  });

  it('the same filters can sit outside the table, sharing its state', async () => {
    function Page() {
      const files = useMemo(() => [new NodeFile([makeCsv(30)], 'a.csv') as unknown as File], []);
      const data = useDataSource(files, { create: createInlineSource, columns: { amount: 'decimal' } });
      const state = useDataViewState({ pageSize: 50 });
      return (
        <>
          <DataFilters data={data} state={state} columns={['name']} />
          <DataTable data={data} state={state} label="Shared" toolbar={false} />
        </>
      );
    }
    render(<Page />);
    await ready();
    fireEvent.change(await screen.findByLabelText('name: value'), { target: { value: 'Name 003' } });
    await waitFor(() => expect(rowsOf()).toHaveLength(1), { timeout: 3000 });
  });
});

describe('columns', () => {
  it('hides, shows, widens and pins columns, and reports a state an app can save', async () => {
    const onColumnStateChange = vi.fn();
    render(<Harness onColumnStateChange={onColumnStateChange} />);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Show name/ }));
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['id', 'amount', 'active']);
    expect(onColumnStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ hidden: ['name'] }));
    await waitFor(() => expect(cellsOf(rowsOf()[0]!)).toEqual(['1', '0.00', 'true']));
    fireEvent.click(screen.getByRole('checkbox', { name: /Pin amount/ }));
    expect(screen.getByRole('columnheader', { name: /amount/ }).getAttribute('data-pin')).toBe('0');
    expect(screen.getAllByRole('columnheader')[0]!.textContent).toBe('amount'); // pinned columns come first
    fireEvent.click(screen.getByRole('button', { name: 'Wider: amount' }));
    expect(onColumnStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ widths: { amount: 180 } }));
    expect((document.querySelector('col[data-w="0"]') as HTMLElement).style.width).toBe('180px');
  });

  it('keeps one column, and a column state given by the app wins', async () => {
    render(<Harness columnState={{ hidden: ['name', 'amount', 'active'] }} />);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    expect((screen.getByRole('checkbox', { name: /Show id/ }) as HTMLInputElement).disabled).toBe(true);
  });

  it('Escape closes the menu and returns to its button', async () => {
    render(<Harness />);
    await ready();
    const button = screen.getByRole('button', { name: 'Columns' });
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(screen.getByRole('checkbox', { name: /Show id/ }), { key: 'Escape' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });
});

describe('choosing rows', () => {
  it('chooses a row, the rows of a page, and then every row the filter matches', async () => {
    render(<Harness selectable />);
    await ready();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select row 2' }));
    expect(part('selection')!.textContent).toMatch(/^1 row selected/);
    expect(rowsOf()[1]!.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }));
    expect(part('selection')!.textContent).toMatch(/^50 rows selected/);
    fireEvent.click(screen.getByRole('button', { name: 'Select all 120 rows' }));
    expect(part('selection')!.textContent).toMatch(/^120 rows selected/);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select row 3' })); // an exception
    expect(part('selection')!.textContent).toMatch(/^119 rows selected/);
    await waitFor(() => expect(live()).toContain('119 rows selected'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(part('selection')).toBeNull();
  });

  it('copies the chosen rows as text a spreadsheet can paste', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<Harness selectable />);
    await ready();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select row 1' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select row 2' }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy selected rows' })));
    expect(writeText).toHaveBeenCalledWith('id\tname\tamount\tactive\n1\tName 001\t0.00\ttrue\n2\tName 002\t3.70\tfalse');
  });
});

describe('editing', () => {
  const cell = (row: number, col: number) => document.querySelector<HTMLElement>(`[data-cell="${row}:${col}"]`)!;

  it('moves between cells with the arrow keys, by page, and to the ends', async () => {
    render(<Harness editable />);
    await ready();
    expect(cell(0, 0).tabIndex).toBe(0);
    expect(cell(1, 0).tabIndex).toBe(-1);
    cell(0, 0).focus();
    fireEvent.keyDown(cell(0, 0), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(cell(1, 0));
    fireEvent.keyDown(cell(1, 0), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(cell(1, 1));
    fireEvent.keyDown(cell(1, 1), { key: 'End' });
    expect(document.activeElement).toBe(cell(1, 3));
    fireEvent.keyDown(cell(1, 3), { key: 'ArrowUp' });
    fireEvent.keyDown(cell(0, 3), { key: 'Home', ctrlKey: true });
    expect(document.activeElement).toBe(cell(0, 0));
    expect(cell(0, 0).tabIndex).toBe(0);
    fireEvent.keyDown(cell(0, 0), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(cell(0, 0)); // there is nothing to the left
  });

  it('arrow down from the last row of a page goes on to the next page', async () => {
    render(<Harness editable />);
    await ready();
    cell(49, 1).focus();
    fireEvent.keyDown(cell(49, 1), { key: 'ArrowDown' });
    await waitFor(() => expect(document.activeElement).toBe(cell(50, 1)));
    expect(screen.getByRole('cell', { name: 'Name 051' })).toBeTruthy();
  });

  it('Enter starts an edit, Enter saves it, and the cell says it was edited', async () => {
    render(<Harness editable />);
    await ready();
    cell(1, 1).focus();
    fireEvent.keyDown(cell(1, 1), { key: 'Enter' });
    const editor = await screen.findByRole('textbox', { name: /Edit name, row 2/ });
    expect(document.activeElement).toBe(editor);
    expect((editor as HTMLInputElement).value).toBe('Name 002');
    fireEvent.change(editor, { target: { value: 'Renamed' } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    await screen.findByText('Renamed');
    expect(cell(1, 1).hasAttribute('data-edited')).toBe(true);
    expect(cell(1, 1).textContent).toBe('Renamed (edited)');
    // the table gives the focus back in an effect, which a busy machine runs after the text appears
    await waitFor(() => expect(document.activeElement).toBe(cell(1, 1)));
    expect(live()).toContain('Edit name: Renamed');
  });

  it('Escape leaves the cell as it was', async () => {
    render(<Harness editable />);
    await ready();
    fireEvent.doubleClick(cell(0, 1));
    const editor = await screen.findByRole('textbox');
    fireEvent.change(editor, { target: { value: 'Changed' } });
    fireEvent.keyDown(editor, { key: 'Escape' });
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(cell(0, 1).textContent).toBe('Name 001');
    expect(document.activeElement).toBe(cell(0, 1));
  });

  it('refuses a value that does not fit the column, says why, and saves a good one', async () => {
    render(<Harness editable />);
    await ready();
    fireEvent.doubleClick(cell(0, 2));
    const editor = await screen.findByRole('textbox');
    fireEvent.change(editor, { target: { value: '12.345' } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect((await editorError()).textContent).toBe('Enter a number with at most 2 decimal places');
    expect(editor.getAttribute('aria-invalid')).toBe('true');
    expect(editor.getAttribute('aria-describedby')).toBe(part('editor-error')!.id);
    fireEvent.change(editor, { target: { value: '12.34' } });
    expect(part('editor-error')).toBeNull();
    fireEvent.keyDown(editor, { key: 'Enter' });
    await screen.findByText(/12\.34/);
  });

  it('an app can add its own rule', async () => {
    render(<Harness editable columns={{ name: { validate: (value) => (value.length > 8 ? 'At most 8 characters' : undefined) } }} />);
    await ready();
    fireEvent.doubleClick(cell(0, 1));
    const editor = await screen.findByRole('textbox');
    fireEvent.change(editor, { target: { value: 'much too long' } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect((await editorError()).textContent).toBe('At most 8 characters');
  });

  it('undoes and redoes with the buttons and with the keyboard', async () => {
    render(<Harness editable />);
    await ready();
    const undo = screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement;
    expect(undo.disabled).toBe(true);
    fireEvent.doubleClick(cell(0, 1));
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'One' } });
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    await screen.findByText(/One/);
    await waitFor(() => expect(undo.disabled).toBe(false));
    fireEvent.click(undo);
    await waitFor(() => expect(cell(0, 1).textContent).toBe('Name 001'));
    expect((screen.getByRole('button', { name: 'Redo' }) as HTMLButtonElement).disabled).toBe(false);
    cell(0, 1).focus();
    fireEvent.keyDown(cell(0, 1), { key: 'z', ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(cell(0, 1).textContent).toMatch(/^One/));
    fireEvent.keyDown(cell(0, 1), { key: 'z', metaKey: true });
    await waitFor(() => expect(cell(0, 1).textContent).toBe('Name 001'));
  });

  it('a column marked not editable says so when Enter is pressed', async () => {
    render(<Harness editable columns={{ id: { editable: false } }} />);
    await ready();
    cell(0, 0).focus();
    fireEvent.keyDown(cell(0, 0), { key: 'Enter' });
    expect(screen.queryByRole('textbox')).toBeNull();
    await waitFor(() => expect(live()).toContain('This cell cannot be edited.'));
  });

  it('a table that is not editable is a plain table, with no grid keys', async () => {
    render(<Harness />);
    await ready();
    expect(screen.getByRole('table').getAttribute('role')).toBeNull();
    expect(document.querySelector('[data-cell]')).toBeNull();
  });
});

describe('what it says when there is nothing to show', () => {
  it('asks for a file', () => {
    render(<Harness noFile />);
    expect(screen.getByText('Choose a file to see its rows.')).toBeTruthy();
  });

  it('says a file has no rows', async () => {
    render(<Harness csv={header} />);
    await screen.findByText('This file has no rows.');
  });

  it('shows why a file could not be read', async () => {
    render(<Harness csv={'{"a":1}'} fileName="one.json" />);
    await waitFor(() => expect(part('notice', '[data-kind="error"]')?.textContent).toMatch(/could not be shown/));
  });

  it('says how many records were left out', async () => {
    render(<Harness csv={'a,b\n1,2\n3\n4,5\n'} />);
    await screen.findByText(/1 record was left out/);
  });
});

describe('looks', () => {
  it('the parts take class names, and a header can be changed', async () => {
    render(<Harness className="mine" classNames={{ scroller: 'scroller-x' }} columns={{ name: { header: 'Customer' } }} />);
    await ready();
    expect(document.querySelector('.mine')).toBeTruthy();
    expect(document.querySelector('.scroller-x')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Customer/ })).toBeTruthy();
  });

  it('words can be changed', async () => {
    render(<Harness labels={{ filters: 'Filtres', rowCount: (shown, total) => `${shown}/${total} lignes` }} />);
    await ready();
    expect(screen.getByRole('button', { name: 'Filtres' })).toBeTruthy();
    expect(countText()).toBe('120/120 lignes');
  });
});

describe('scrolling through rows', () => {
  const geometry = (client: number) => {
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => client });
  };

  it('draws only the rows in view, and the rest as one tall area', async () => {
    render(<Harness mode="scroll" csv={makeCsv(5000)} />);
    await screen.findByRole('cell', { name: '1' });
    expect(rowsOf().length).toBeLessThan(40);
    expect(screen.queryByLabelText('Rows per page')).toBeNull();
    const table = screen.getByRole('table');
    // the first rows are shown before the whole file has been counted
    await waitFor(() => expect(table.getAttribute('aria-rowcount')).toBe('5001'), { timeout: 5000 });
    expect(rowsOf()[0]!.getAttribute('aria-rowindex')).toBe('2');
    await waitFor(() => expect((document.querySelector('[data-hl-part="spacer"]') as HTMLElement).style.height).toBe(`${5000 * 40 + 0}px`));
  });

  it('draws the rows where it has been scrolled to, with their true row numbers', async () => {
    render(<Harness mode="scroll" csv={makeCsv(5000)} />);
    await screen.findByRole('cell', { name: '1' });
    const scroller = document.querySelector<HTMLElement>('[data-hl-part="scroller"]')!;
    scroller.scrollTop = 40 * 2500 + 10;
    fireEvent.scroll(scroller);
    await screen.findByRole('cell', { name: '2501' }, { timeout: 3000 });
    const first = rowsOf()[0]!;
    expect(Number(first.getAttribute('aria-rowindex'))).toBeGreaterThan(2400);
    expect(document.querySelector<HTMLElement>('tbody')!.style.transform).toBe('translateY(-10px)');
  });

  it('keeps the grid keys working, and PageDown goes a screenful', async () => {
    geometry(440);
    try {
      render(<Harness mode="scroll" editable csv={makeCsv(2000)} />);
      await ready();
      const cell = (row: number, col: number) => document.querySelector<HTMLElement>(`[data-cell="${row}:${col}"]`);
      cell(0, 0)!.focus();
      fireEvent.keyDown(cell(0, 0)!, { key: 'PageDown' });
      await waitFor(() => expect(document.activeElement).toBe(cell(10, 0)));
      fireEvent.keyDown(cell(10, 0)!, { key: 'End', ctrlKey: true });
      fireEvent.scroll(document.querySelector('[data-hl-part="scroller"]')!); // jsdom scrolls without saying so
      await waitFor(() => expect(document.activeElement).toBe(cell(1999, 3)), { timeout: 3000 });
      fireEvent.keyDown(cell(1999, 3)!, { key: 'PageUp' });
      fireEvent.scroll(document.querySelector('[data-hl-part="scroller"]')!);
      await waitFor(() => expect(document.activeElement).toBe(cell(1989, 3)), { timeout: 3000 });
    } finally {
      delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
    }
  });

  it('goes back to the top when the question changes', async () => {
    render(<Harness mode="scroll" csv={makeCsv(2000)} />);
    await screen.findByRole('cell', { name: '1' });
    const scroller = document.querySelector<HTMLElement>('[data-hl-part="scroller"]')!;
    scroller.scrollTop = 4000;
    fireEvent.scroll(scroller);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Name 0010' } });
    await waitFor(() => expect(scroller.scrollTop).toBe(0), { timeout: 3000 });
  });
});

describe('more of the keyboard and the mouse', () => {
  const cell = (row: number, col: number) => document.querySelector<HTMLElement>(`[data-cell="${row}:${col}"]`)!;

  it('F2 edits, Tab saves, Ctrl+Y redoes, Ctrl+Z undoes, and leaving a good edit saves it', async () => {
    render(<Harness editable />);
    await ready();
    cell(0, 1).focus();
    fireEvent.keyDown(cell(0, 1), { key: 'F2' });
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Tabbed' } });
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab' });
    await screen.findByText(/Tabbed/);
    cell(0, 1).focus();
    fireEvent.keyDown(cell(0, 1), { key: 'z', ctrlKey: true });
    await waitFor(() => expect(cell(0, 1).textContent).toBe('Name 001'));
    fireEvent.keyDown(cell(0, 1), { key: 'y', ctrlKey: true });
    await waitFor(() => expect(cell(0, 1).textContent).toMatch(/^Tabbed/));
    fireEvent.doubleClick(cell(1, 1));
    const editor = await screen.findByRole('textbox');
    fireEvent.change(editor, { target: { value: 'Blurred' } });
    fireEvent.blur(editor);
    await screen.findByText(/Blurred/);
  });

  it('leaving an edit that is not good keeps it open with its message, and an unchanged value just closes', async () => {
    render(<Harness editable />);
    await ready();
    fireEvent.doubleClick(cell(0, 2));
    let editor = await screen.findByRole('textbox');
    fireEvent.change(editor, { target: { value: 'abc' } });
    fireEvent.blur(editor);
    await waitFor(() => expect(part('editor-error')).toBeTruthy());
    fireEvent.blur(editor);
    expect(screen.getByRole('textbox')).toBeTruthy();
    fireEvent.keyDown(editor, { key: 'Escape' });
    fireEvent.doubleClick(cell(0, 2));
    editor = await screen.findByRole('textbox');
    fireEvent.keyDown(editor, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(cell(0, 2).hasAttribute('data-edited')).toBe(false);
  });

  it('a column can show a cell its own way, and editing still works on the text', async () => {
    render(<Harness editable columns={{ amount: { render: (value) => <b>${value}</b> } }} />);
    await ready();
    expect(cell(0, 2).textContent).toBe('$0.00');
    fireEvent.doubleClick(cell(0, 2));
    expect(((await screen.findByRole('textbox')) as HTMLInputElement).value).toBe('0.00');
  });

  it('a page size the app did not list is still offered', async () => {
    render(<Harness initialState={{ pageSize: 30 }} />);
    await ready();
    expect(rowsOf()).toHaveLength(30);
    expect(within(screen.getByLabelText('Rows per page')).getAllByRole('option').map((o) => o.textContent)).toEqual(['25', '30', '50', '100', '200']);
  });

  it('dragging a heading edge changes a width within limits; a double click puts it back', async () => {
    const onColumnStateChange = vi.fn();
    render(<Harness onColumnStateChange={onColumnStateChange} />);
    await ready();
    const handle = document.querySelectorAll<HTMLElement>('[data-hl-part="resize"]')[1]!;
    handle.setPointerCapture = vi.fn();
    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 150 });
    expect(onColumnStateChange).toHaveBeenLastCalledWith({ widths: { name: 210 } });
    fireEvent.pointerMove(handle, { clientX: 5000 });
    expect(onColumnStateChange).toHaveBeenLastCalledWith({ widths: { name: 800 } });
    fireEvent.pointerUp(handle);
    onColumnStateChange.mockClear();
    fireEvent.pointerMove(handle, { clientX: 10 });
    expect(onColumnStateChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 });
    fireEvent.pointerCancel(handle);
    fireEvent.doubleClick(handle);
    expect(onColumnStateChange).toHaveBeenLastCalledWith({ widths: {} });
  });

  it('downloads the rows of the current question as CSV', async () => {
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<Harness exportName="orders-out.csv" />);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    // the file is built from a stream, which is slow on a busy CI machine
    await waitFor(() => expect(click).toHaveBeenCalled(), { timeout: 20_000 });
    expect(create).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:x');
    click.mockRestore();
  }, 30_000);

  it('toolbar parts can be turned off one at a time', async () => {
    render(<Harness toolbar={{ search: true }} />);
    await ready();
    expect(screen.getByRole('searchbox')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Filters' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Columns' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull();
  });
});

describe('an edit belongs to the row, the column and the file it was started on (HL-97)', () => {
  const cell = (row: number, col: number) => document.querySelector<HTMLElement>(`[data-cell="${row}:${col}"]`)!;
  const first = 'id,name,amount,active\n1,Ann,2.00,true\n2,Bob,5.00,false\n3,Cy,7.00,true\n';
  const second = 'id,name,amount,active\n1,Dee,2.00,true\n2,Eli,9.00,false\n3,Flo,4.00,true\n';
  const startBadEdit = async (row: number, col: number, value = '2.333') => {
    fireEvent.doubleClick(cell(row, col));
    const editor = await screen.findByRole('textbox');
    fireEvent.change(editor, { target: { value } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    await editorError();
    return editor;
  };

  it('is dropped when another file is opened, so it cannot change that file', async () => {
    const { rerender } = render(<Harness editable csv={first} fileName="a.csv" />);
    await ready();
    await startBadEdit(0, 2);
    rerender(<Harness editable csv={second} fileName="b.csv" />);
    await screen.findByText('Dee');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(part('editor-error')).toBeNull();
    expect(cell(0, 2).textContent).toBe('2.00');
    expect(cell(0, 2).hasAttribute('data-edited')).toBe(false);
    expect(document.querySelector('[data-editing]')).toBeNull();
  });

  it('is dropped when the rows are sorted, so it is not shown on another row', async () => {
    render(<Harness editable csv={first} />);
    await ready();
    await startBadEdit(0, 2);
    const amount = screen.getByRole('button', { name: /amount/ });
    fireEvent.click(amount);
    fireEvent.click(amount); // descending: 7.00, 5.00, 2.00
    await waitFor(() => expect(cell(0, 2).textContent).toBe('7.00'));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(document.querySelector('[data-editing]')).toBeNull();
  });

  it('is dropped when the page changes', async () => {
    render(<Harness editable />);
    await ready();
    await startBadEdit(0, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    await screen.findByRole('cell', { name: '51' });
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Page 1' }));
    await ready();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('stays on its own column when another column is hidden', async () => {
    render(<Harness editable csv={first} />);
    await ready();
    await startBadEdit(0, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Show name/ }));
    await waitFor(() => expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['id', 'amount', 'active']));
    const editors = screen.queryAllByRole('textbox');
    expect(editors.every((e) => /Edit amount/.test(e.getAttribute('aria-label') ?? ''))).toBe(true);
    expect(editors).toHaveLength(1);
  });

  it('is dropped when its own column is hidden', async () => {
    render(<Harness editable csv={first} />);
    await ready();
    await startBadEdit(0, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Show amount/ }));
    await waitFor(() => expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['id', 'name', 'active']));
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('a save that finishes after the file changed does not close an edit in the new file', async () => {
    const { rerender } = render(<Harness editable csv={first} fileName="a.csv" />);
    await ready();
    fireEvent.doubleClick(cell(0, 1));
    const editor = await screen.findByRole('textbox');
    fireEvent.change(editor, { target: { value: 'Anna' } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    rerender(<Harness editable csv={second} fileName="b.csv" />);
    await screen.findByText('Dee');
    fireEvent.doubleClick(cell(1, 1));
    const again = await screen.findByRole('textbox');
    expect((again as HTMLInputElement).value).toBe('Eli');
    await act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(screen.getByRole('textbox')).toBe(again);
  });

  it('the rows chosen in one file are not chosen in another, and the new file starts on its first page', async () => {
    const { rerender } = render(<Harness selectable csv={makeCsv(120)} fileName="a.csv" />);
    await ready();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select row 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    await screen.findByRole('cell', { name: '51' });
    rerender(<Harness selectable csv={makeCsv(130)} fileName="b.csv" />);
    await waitFor(() => expect(countText()).toBe('130 rows'));
    await ready();
    expect(part('selection')).toBeNull();
    expect(rowsOf()).toHaveLength(50);
    expect(cellsOf(rowsOf()[0]!)[1]).toBe('1'); // the first cell is the check box
  });
});

describe('the empty state', () => {
  it('can be replaced, told whether filters are on, and can clear them', async () => {
    render(<Harness initialState={{ search: 'zzz' }} emptyState={({ filtered, clearFilters }) => <button type="button" onClick={clearFilters}>{filtered ? 'Start over' : 'Nothing'}</button>} />);
    const again = await screen.findByRole('button', { name: 'Start over' });
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    fireEvent.click(again);
    await ready();
    expect(rowsOf()).toHaveLength(50);
  });

  it('can be left empty, for a page that says it elsewhere', async () => {
    render(<Harness initialState={{ search: 'zzz' }} emptyState={() => null} />);
    await waitFor(() => expect(part('empty')).toBeTruthy());
    expect(part('empty')!.textContent).toBe('');
  });
});
