import { useAnnouncer } from '@koiwu/react-hooklink';
import type { DataRow } from '@koiwu/react-hooklink-data';
import { useDataHistory, useDataView, useDataViewState, type DataViewStateOptions, type UseDataSource, type UseDataViewState } from '@koiwu/react-hooklink-data/react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Pagination } from '../forms/navigation';
import { ProgressBar } from '../forms/display';
import { cx, type ClassNames } from '../forms/shared';
import { checkValue, MAX_WIDTH, MIN_WIDTH, resolveColumns, type ColumnConfig, type ColumnState, type ShownColumn } from './columns';
import { ColumnFilter } from './filters';
import { defaultLabels, type TableLabels } from './labels';
import { ColumnsMenu } from './menu';
import { rowAt, rowsInBody, scrollToShow, spacerHeight, type Geometry } from './scale';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** The width of the column of check boxes, in pixels. */
const SELECT_WIDTH = 44;
/** Rows are asked for in blocks, so that scrolling a little does not ask again. */
const BLOCK = 25;
/** A cell is drawn from at most this many characters; the whole text is in the editor. */
const MAX_SHOWN = 1000;
const SETTLE_MS = 500;

export type DataTablePart =
  | 'root'
  | 'toolbar'
  | 'search'
  | 'button'
  | 'count'
  | 'selection'
  | 'notice'
  | 'scroller'
  | 'table'
  | 'head'
  | 'headerCell'
  | 'sort'
  | 'row'
  | 'cell'
  | 'footer'
  | 'empty';

export interface DataTableProps {
  /** The data from `useDataSource`. */
  data: UseDataSource;
  /** The table's name, read aloud and shown to nobody: "Orders". */
  label: string;
  /** The view's state from `useDataViewState`, when something else on the page shares it (filters, a chart). Leave it out and the table keeps its own. */
  state?: UseDataViewState;
  /** The starting page size, sort, filters and search, when the table keeps its own state. */
  initialState?: DataViewStateOptions;
  /** Settings by column key. */
  columns?: Record<string, ColumnConfig>;
  /** Which columns are hidden, how wide, and which are pinned, when you save them. */
  columnState?: ColumnState;
  defaultColumnState?: ColumnState;
  onColumnStateChange?: (state: ColumnState) => void;
  /** `'pages'` shows one page at a time (default). `'scroll'` scrolls through all the rows, drawing only those in view. */
  mode?: 'pages' | 'scroll';
  /** The page sizes to offer. Default 25, 50, 100, 200. */
  pageSizes?: number[];
  /** Height of a row in pixels. Rows do not wrap, so every row has this height. Default 40. */
  rowHeight?: number;
  /** Cells can be edited. Turns the table into a grid with arrow keys. */
  editable?: boolean;
  /** A column of check boxes to choose rows. */
  selectable?: boolean;
  /** Which parts of the toolbar to show. All by default. */
  toolbar?: boolean | { search?: boolean; filters?: boolean; columns?: boolean; export?: boolean };
  /** Milliseconds the search box waits after a key before it asks the engine. Default 50. */
  searchDelay?: number;
  /** The file name of an export. Default: "export.csv". */
  exportName?: string;
  labels?: Partial<TableLabels>;
  /** What to show when there are no rows, in place of the built-in words and "Clear filters" button. Return `null` to show nothing. */
  emptyState?: (state: { filtered: boolean; clearFilters: () => void }) => ReactNode;
  className?: string;
  classNames?: ClassNames<DataTablePart>;
}

interface Editing {
  /** Tells this edit from the one before it: an answer that comes back late is ignored if it is not for the edit now open. */
  id: number;
  /** The file and the question this edit was started in. It is dropped when either changes, so it cannot change another file or another row. */
  source: UseDataSource['source'];
  query: UseDataViewState['query'];
  row: DataRow;
  /** Position in the table, counting from the first row (to put focus back there). */
  index: number;
  /** The column's key, not its place, which moves when columns are hidden or pinned. */
  key: string;
  draft: string;
  original: string;
  error?: string | undefined;
  saving?: boolean;
}

const shortened = (text: string) => (text.length > MAX_SHOWN ? `${text.slice(0, MAX_SHOWN)}…` : text);

/** Words for what a sort does, for the announcement after it settles. */
function sortWords(state: UseDataViewState, headers: Map<string, string>, labels: TableLabels): string {
  const first = state.sort[0];
  if (!first) return '';
  return labels.sortedBy(headers.get(first.column) ?? first.column, first.direction === 'desc' ? 'descending' : 'ascending');
}

/**
 * A table of the rows in a data source, for files of any size. Shows a page at a time, or scrolls through all of
 * them; sorts, filters and searches in the worker; chooses and edits rows; and says in words what changes.
 *
 * const data = useDataSource(files);
 * <DataTable data={data} label="Orders" editable selectable />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/table.md
 */
export function DataTable({ searchDelay = 50,
  data,
  label,
  state: given,
  initialState,
  columns: configs = {},
  columnState,
  defaultColumnState,
  onColumnStateChange,
  mode = 'pages',
  pageSizes = [25, 50, 100, 200],
  rowHeight = 40,
  editable = false,
  selectable = false,
  toolbar = true,
  exportName = 'export.csv',
  labels,
  emptyState,
  className,
  classNames,
}: DataTableProps) {
  const text: TableLabels = { ...defaultLabels, ...labels };
  const own = useDataViewState({ pageSize: pageSizes[1] ?? pageSizes[0] ?? 50, ...initialState });
  const state = given ?? own;
  const history = useDataHistory(data);
  const announce = useAnnouncer();
  const { snapshot } = data;
  const scroll = mode === 'scroll';
  const bar = toolbar === true ? { search: true, filters: true, columns: true, export: true } : toolbar === false ? {} : toolbar;

  // ---- columns ----
  const [ownColumns, setOwnColumns] = useState<ColumnState>(defaultColumnState ?? {});
  const columnsNow = columnState ?? ownColumns;
  const setColumns = (next: ColumnState) => {
    if (columnState === undefined) setOwnColumns(next);
    onColumnStateChange?.(next);
  };
  const shown = resolveColumns(snapshot.columns, columnsNow, configs);
  const keys = shown.map((c) => c.column.key);
  const headers = new Map(shown.map((c) => [c.column.key, c.header]));
  const pinned = shown.filter((c) => c.pin >= 0).length;

  // ---- what is on screen, and what to ask for ----
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const headRef = useRef<HTMLTableSectionElement>(null);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const [box, setBox] = useState({ client: 0, header: 0 });
  const [scrollTop, setScrollTop] = useState(0);
  const [known, setKnown] = useState(0);
  const [showFilters, setShowFilters] = useState(false);
  const [round, setRound] = useState(0);
  const body = Math.max(rowHeight, (box.client || 400) - box.header);
  const geometry: Geometry = { total: known || snapshot.rowCount, rowHeight, body, header: box.header };
  const { first, offset: shift } = scroll ? rowAt(scrollTop, geometry) : { first: state.offset, offset: 0 };
  const inBody = Math.ceil(rowsInBody(geometry)) + 1;
  let page: { offset: number; limit: number; columns: string[] };
  if (scroll) {
    const start = Math.max(0, Math.floor(first / BLOCK) * BLOCK - BLOCK);
    const end = Math.max(start + BLOCK * 4, (Math.floor((first + inBody) / BLOCK) + 2) * BLOCK);
    page = { offset: start, limit: Math.min(10_000, end - start), columns: keys };
  } else page = { offset: state.offset, limit: state.pageSize, columns: keys };
  const view = useDataView(data, state.query, page);
  if (view.result && view.total !== known) setKnown(view.total);
  const total = view.result ? view.total : snapshot.rowCount;
  const at = new Map(view.columns.map((key, i) => [key, i]));

  const items: Array<{ index: number; row: DataRow | undefined }> = [];
  if (view.result) {
    if (scroll) {
      for (let i = first; i < Math.min(total, first + inBody); i++) items.push({ index: i, row: view.rows[i - view.result.offset] });
    } else view.rows.forEach((row, i) => items.push({ index: view.result!.offset + i, row }));
  }

  // ---- grid position, editing, focus ----
  const [active, setActive] = useState<{ row: number; col: number } | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const editingRef = useRef<Editing | null>(null);
  const editSerial = useRef(0);
  const wanted = useRef<{ row: number; col: number } | null>(null);
  const grid = editable;
  const firstCol = selectable ? -1 : 0;
  const tabRow = active && items.some((item) => item.index === active.row) ? active.row : items[0]?.index;
  const tabCol = active?.col ?? firstCol;

  const geometryRef = useRef(geometry);
  const scrollTopRef = useRef(scrollTop);
  useEffect(() => {
    geometryRef.current = geometry;
    scrollTopRef.current = scrollTop;
  });

  /** Moves the grid's position, and the page or scroll with it, and focuses the cell once it is drawn. */
  const go = (row: number, col: number) => {
    const r = Math.min(Math.max(0, row), Math.max(0, total - 1));
    const c = Math.min(Math.max(firstCol, col), shown.length - 1);
    setActive({ row: r, col: c });
    wanted.current = { row: r, col: c };
    if (scroll) {
      const to = scrollToShow(r, scrollTopRef.current, geometryRef.current);
      if (to !== null && scrollerRef.current) scrollerRef.current.scrollTop = to;
    } else {
      const target = Math.floor(r / state.pageSize);
      if (target !== state.page) state.setPage(target);
    }
  };

  useEffect(() => {
    const goal = wanted.current;
    if (!goal || !rootRef.current) return;
    const cell = rootRef.current.querySelector<HTMLElement>(`[data-cell="${goal.row}:${goal.col}"]`);
    if (!cell) return;
    wanted.current = null;
    (goal.col === -1 ? cell.querySelector<HTMLElement>('input') : cell)?.focus();
  });

  // ---- measuring, widths, scroll position (written to the elements, never as inline styles in the markup) ----
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setBox({ client: scroller.clientHeight, header: headRef.current?.offsetHeight ?? 0 }));
    observer.observe(scroller);
    if (headRef.current) observer.observe(headRef.current);
    return () => observer.disconnect();
  }, [showFilters, scroll]);

  const widthsKey = shown.map((c) => c.width).join(',');
  useIsomorphicLayoutEffect(() => {
    const table = tableRef.current;
    const root = rootRef.current;
    if (!table || !root) return;
    let sum = selectable ? SELECT_WIDTH : 0;
    const pins: number[] = [];
    shown.forEach((c, i) => {
      const col = table.querySelector<HTMLElement>(`col[data-w="${i}"]`);
      if (col) col.style.width = `${c.width}px`;
      if (c.pin >= 0) pins[c.pin] = sum;
      sum += c.width;
    });
    table.style.width = `${sum}px`;
    pins.forEach((left, k) => root.style.setProperty(`--hl-pin-${k}`, `${left}px`));
    root.style.setProperty('--hl-row-height', `${rowHeight}px`);
  }, [widthsKey, selectable, rowHeight, showFilters]);

  useIsomorphicLayoutEffect(() => {
    if (!scroll) return;
    if (spacerRef.current) spacerRef.current.style.height = `${spacerHeight(geometry)}px`;
    if (layerRef.current) layerRef.current.style.height = `${box.client || 400}px`;
    if (bodyRef.current) bodyRef.current.style.transform = shift > 0 ? `translateY(${-shift}px)` : '';
  });

  // Another file was opened: what belonged to the old one (the place in the grid, the chosen rows, the page, the scroll) is forgotten.
  // The view's own state starts again; state an app passed in keeps its filters and sort (the app owns them) but loses the chosen rows,
  // whose ids mean rows of the old file.
  const lastSource = useRef(data.source);
  useIsomorphicLayoutEffect(() => {
    const before = lastSource.current;
    lastSource.current = data.source;
    if (!before || before === data.source) return;
    setActive(null);
    setEditing(null);
    setKnown(0);
    setScrollTop(0);
    wanted.current = null;
    if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
    if (given) given.clearSelection();
    else own.reset();
  }, [data.source]);

  // The query changed: back to the top.
  const queryKey = JSON.stringify(state.query);
  const lastQuery = useRef(queryKey);
  useEffect(() => {
    if (lastQuery.current === queryKey) return;
    lastQuery.current = queryKey;
    if (scrollerRef.current && scroll) scrollerRef.current.scrollTop = 0;
  }, [queryKey, scroll]);

  // ---- saying what happened, in words, once ----
  const settled = useRef(queryKey);
  useEffect(() => {
    if (view.loading || view.stale || snapshot.status !== 'ready') return;
    const key = `${queryKey}:${view.total}`;
    if (settled.current === key || settled.current === queryKey) {
      settled.current = key;
      return;
    }
    const timer = setTimeout(() => {
      settled.current = key;
      announce(text.settled(view.total, snapshot.rowCount, sortWords(state, headers, text)));
    }, SETTLE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- announced when the answer to a query settles, not when words change
  }, [queryKey, view.total, view.loading, view.stale, snapshot.status]);

  const said = useRef({ start: false, half: false, done: false });
  useEffect(() => {
    const memo = said.current;
    // A file read before is read again (another file, or the same one chosen anew): the milestones start over.
    if (snapshot.status === 'opening' && memo.done) Object.assign(memo, { start: false, half: false, done: false });
    if (snapshot.status === 'opening' && !memo.start) {
      memo.start = true;
      announce(text.reading(0));
    } else if (snapshot.status === 'opening' && snapshot.progress >= 0.5 && !memo.half) {
      memo.half = true;
      announce(text.reading(50));
    } else if (snapshot.status === 'ready' && memo.start && !memo.done) {
      memo.done = true;
      announce(text.settled(snapshot.rowCount, snapshot.rowCount, ''));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- milestones, not every step of progress
  }, [snapshot.status, snapshot.progress >= 0.5]);

  // ---- selection ----
  const ids = items.flatMap((item) => (item.row ? [item.row.id] : []));
  const allOn = ids.length > 0 && ids.every((id) => state.selection.isSelected(id));
  const someOn = ids.some((id) => state.selection.isSelected(id));
  const selectedCount = state.selection.count(total);
  const headCheck = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (headCheck.current) headCheck.current.indeterminate = someOn && !allOn;
  }, [someOn, allOn]);
  const lastSelected = useRef(0);
  useEffect(() => {
    if (lastSelected.current === selectedCount) return;
    lastSelected.current = selectedCount;
    announce(selectedCount === 0 ? text.clearSelection : text.selected(selectedCount));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- said when the count changes
  }, [selectedCount]);

  const copySelected = async () => {
    const rows = items.flatMap((item) => (item.row && state.selection.isSelected(item.row.id) ? [item.row] : []));
    const lines = [shown.map((c) => c.header).join('\t'), ...rows.map((row) => shown.map((c) => (row.cells[at.get(c.column.key) ?? -1] ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t'))];
    await navigator.clipboard?.writeText(lines.join('\n'));
    announce(text.copied(rows.length));
  };

  // ---- editing ----
  // An edit belongs to the file, the question, the row and the column it began in. If the file or the question changes it is
  // not shown (and is dropped just below); it is found again by the row's identity and the column's key, never by position.
  const live = editing && editing.source === data.source && editing.query === state.query ? editing : null;
  const editColumn = (edit: Editing) => shown.findIndex((c) => c.column.key === edit.key);
  useIsomorphicLayoutEffect(() => {
    editingRef.current = editing;
    if (!editing) return;
    const rowsKnown = view.result && !view.loading && !view.stale;
    const gone =
      editing.source !== data.source ||
      editing.query !== state.query ||
      editColumn(editing) < 0 ||
      (rowsKnown && !editing.saving && !items.some((item) => item.row?.id === editing.row.id));
    if (gone) setEditing(null);
  });
  const columnEditable = (c: ShownColumn) => editable && c.config.editable !== false;
  const startEdit = (item: { index: number; row: DataRow | undefined }, col: number) => {
    const c = shown[col];
    if (!c || !item.row || !columnEditable(c) || live?.saving) return;
    if (live && live.row.id === item.row.id && live.key === c.column.key) return;
    const original = item.row.cells[at.get(c.column.key) ?? -1] ?? '';
    setActive({ row: item.index, col });
    setEditing({ id: ++editSerial.current, source: data.source, query: state.query, row: item.row, index: item.index, key: c.column.key, draft: original, original });
  };
  const stopEdit = (refocus: boolean) => {
    if (live && refocus) wanted.current = { row: live.index, col: editColumn(live) };
    setEditing(null);
  };
  const commit = async (edit: Editing) => {
    const col = editColumn(edit);
    const c = shown[col];
    const here = (now: Editing | null) => now?.id === edit.id;
    if (!c || edit.source !== data.source || edit.query !== state.query) return setEditing((now) => (here(now) ? null : now));
    if (edit.draft === edit.original) return stopEdit(true);
    const problem = checkValue(c.column, edit.draft) ?? c.config.validate?.(edit.draft, edit.row);
    if (problem) return setEditing((now) => (here(now) ? { ...edit, error: problem } : now));
    setEditing({ ...edit, saving: true, error: undefined });
    try {
      await history.apply([{ row: edit.row.row, column: c.column.key, value: edit.draft, expected: edit.original }]);
      announce(`${text.edit(c.header)}: ${edit.draft === '' ? '' : edit.draft}`);
      // the file or the question may have changed while it saved: then this is not the edit that is open, and it is left alone
      if (here(editingRef.current)) wanted.current = { row: edit.index, col };
      setEditing((now) => (here(now) ? null : now));
    } catch (error) {
      const code = (error as { code?: string }).code;
      const message = (error as Error).message;
      setEditing((now) => (here(now) ? { ...edit, saving: false, error: code === 'stale' ? `${message}` : message } : now));
    }
  };

  const onBodyKeyDown = (event: KeyboardEvent<HTMLTableSectionElement>) => {
    const target = event.target as HTMLElement;
    const cell = target.closest<HTMLElement>('[data-cell]');
    if (!cell || target.dataset.hlPart === 'editor') return;
    const [rowText, colText] = cell.dataset.cell!.split(':');
    const row = Number(rowText);
    const col = Number(colText);
    const step = scroll ? Math.max(1, Math.floor(rowsInBody(geometry))) : Math.max(1, items.length);
    const key = event.key;
    const mod = event.ctrlKey || event.metaKey;
    const item = items.find((i) => i.index === row);
    let handled = true;
    if (mod && (key === 'z' || key === 'Z')) void (event.shiftKey ? history.redo().then(() => announce(text.redo)) : history.undo().then(() => announce(text.undo)));
    else if (mod && key === 'y') void history.redo().then(() => announce(text.redo));
    else if (key === 'ArrowDown') go(row + 1, col);
    else if (key === 'ArrowUp') go(row - 1, col);
    else if (key === 'ArrowRight') go(row, col + (getComputedStyle(cell).direction === 'rtl' ? -1 : 1));
    else if (key === 'ArrowLeft') go(row, col + (getComputedStyle(cell).direction === 'rtl' ? 1 : -1));
    else if (key === 'PageDown') go(row + step, col);
    else if (key === 'PageUp') go(row - step, col);
    else if (key === 'Home') go(mod ? 0 : row, firstCol);
    else if (key === 'End') go(mod ? total - 1 : row, shown.length - 1);
    else if ((key === 'Enter' || key === 'F2') && item && col >= 0) {
      if (shown[col] && columnEditable(shown[col]!)) startEdit(item, col);
      else announce(text.cantEdit);
    } else handled = false;
    if (handled) event.preventDefault();
  };

  // ---- column header actions ----
  const resizeStart = (event: PointerEvent<HTMLSpanElement>, c: ShownColumn) => {
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const origin = event.clientX;
    const start = c.width;
    const sign = rootRef.current && getComputedStyle(rootRef.current).direction === 'rtl' ? -1 : 1;
    const move = (e: globalThis.PointerEvent) =>
      setColumns({ ...columnsNow, widths: { ...columnsNow.widths, [c.column.key]: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(start + sign * (e.clientX - origin)))) } });
    const stop = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', stop);
      handle.removeEventListener('pointercancel', stop);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  };
  const resetWidth = (c: ShownColumn) => {
    const widths = { ...columnsNow.widths };
    delete widths[c.column.key];
    setColumns({ ...columnsNow, widths });
  };

  const [searchKey, setSearchKey] = useState(0);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(searchTimer.current), []);
  const clearFilters = () => {
    state.setFilters([]);
    state.setSearch('');
    setRound((r) => r + 1);
    setSearchKey((k) => k + 1);
  };

  const exportCsv = async () => {
    const stream = data.source?.export?.(state.query, { format: 'csv', columns: keys });
    if (!stream) return;
    const blob = await new Response(stream).blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = exportName;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const id = useId();
  const headerRows = showFilters ? 2 : 1;
  const failure = view.error ?? (snapshot.status === 'error' ? new Error(snapshot.error?.message ?? text.error) : null);
  const hasSource = data.source !== null;
  const loadingFirst = hasSource && !view.result && !failure;
  const filtersOn = state.filters.length > 0 || state.search !== '';
  const left = snapshot.issues.counts;
  const leftOut = snapshot.incomplete ? Object.values(left).reduce<number>((sum, n) => sum + (n ?? 0), 0) : 0;
  const pageCount = Math.max(1, Math.ceil(total / state.pageSize));

  const cellProps = (col: number, rowIndex: number) => ({
    'data-cell': `${rowIndex}:${col}`,
    ...(grid ? { tabIndex: tabRow === rowIndex && tabCol === col ? 0 : -1 } : {}),
  });
  const pin = (c: ShownColumn) => (c.pin >= 0 ? { 'data-pin': c.pin, ...(c.pin === pinned - 1 ? { 'data-pin-last': '' } : {}) } : {});
  const selectPin = pinned > 0 ? { 'data-pin': 'select' } : {};

  const renderRow = (item: { index: number; row: DataRow | undefined }) => {
    const row = item.row;
    const rowNumber = item.index + 1;
    return (
      <tr key={row?.id ?? `gap-${item.index}`} data-hl-part="row" className={classNames?.row} aria-rowindex={headerRows + rowNumber} aria-selected={selectable && row ? state.selection.isSelected(row.id) : undefined} data-placeholder={row ? undefined : ''}>
        {selectable && (
          <td data-hl-part="cell" data-kind="select" {...selectPin} {...(grid ? cellProps(-1, item.index) : {})}>
            {row && (
              <input
                type="checkbox"
                data-hl-part="check"
                tabIndex={grid ? -1 : undefined}
                aria-label={text.selectRow(rowNumber)}
                checked={state.selection.isSelected(row.id)}
                onChange={() => state.toggleSelected(row.id)}
              />
            )}
          </td>
        )}
        {shown.map((c, col) => {
          const cellText = row ? (row.cells[at.get(c.column.key) ?? -1] ?? '') : '';
          const edited = row?.edited?.includes(at.get(c.column.key) ?? -1);
          const editingHere = live && row && live.row.id === row.id && live.key === c.column.key ? live : null;
          return (
            <td
              key={c.column.key}
              data-hl-part="cell"
              className={classNames?.cell}
              data-align={c.align === 'start' ? undefined : c.align}
              data-edited={edited ? '' : undefined}
              data-editing={editingHere ? '' : undefined}
              data-editable={grid && columnEditable(c) ? '' : undefined}
              {...pin(c)}
              {...(grid ? cellProps(col, item.index) : {})}
              onDoubleClick={grid && row ? () => startEdit(item, col) : undefined}
              onClick={grid ? () => setActive({ row: item.index, col }) : undefined}
            >
              {editingHere ? (
                <CellEditor
                  edit={editingHere}
                  label={`${text.edit(c.header)}, ${text.selectRow(rowNumber).replace(/^\D+/, 'row ')}`}
                  onChange={(draft) => setEditing({ ...editingHere, draft, error: undefined })}
                  onCommit={() => void commit(editingHere)}
                  onCancel={() => stopEdit(true)}
                />
              ) : row ? (
                <>
                  {c.config.render ? c.config.render(cellText, row) : shortened(cellText)}
                  {edited && <span data-hl-part="visually-hidden"> ({text.edited})</span>}
                </>
              ) : null}
            </td>
          );
        })}
      </tr>
    );
  };

  const shownBar = bar.search || bar.filters || bar.columns || bar.export || editable;

  return (
    <div data-hl="table" ref={rootRef} className={cx(className, classNames?.root)} data-mode={mode} data-busy={view.loading || view.stale || snapshot.status === 'opening' ? '' : undefined}>
      {shownBar && (
        <div role="toolbar" aria-label={`${label}: tools`} data-hl-part="toolbar" className={classNames?.toolbar}>
          {bar.search && (
            <input
              key={searchKey}
              type="search"
              data-hl-part="search"
              className={classNames?.search}
              aria-label={text.search}
              placeholder={`${text.search}…`}
              autoComplete="off"
              defaultValue={state.search}
              disabled={!hasSource}
              onChange={(event) => {
                const value = event.target.value;
                clearTimeout(searchTimer.current);
                searchTimer.current = setTimeout(() => state.setSearch(value), searchDelay);
              }}
            />
          )}
          {bar.filters && (
            <button type="button" data-hl-part="button" className={classNames?.button} aria-pressed={showFilters} disabled={!hasSource} onClick={() => setShowFilters(!showFilters)}>
              {showFilters ? text.hideFilters : text.filters}
            </button>
          )}
          {bar.columns && hasSource && <ColumnsMenu columns={snapshot.columns} state={columnsNow} configs={configs} onChange={setColumns} labels={text} className={classNames?.button} />}
          {editable && (
            <>
              <button type="button" data-hl-part="button" className={classNames?.button} disabled={!history.canUndo || history.busy} onClick={() => void history.undo().then(() => announce(text.undo))}>
                {text.undo}
              </button>
              <button type="button" data-hl-part="button" className={classNames?.button} disabled={!history.canRedo || history.busy} onClick={() => void history.redo().then(() => announce(text.redo))}>
                {text.redo}
              </button>
            </>
          )}
          {bar.export && (
            <button type="button" data-hl-part="button" className={classNames?.button} disabled={!hasSource || snapshot.status !== 'ready' || !data.source?.export} onClick={() => void exportCsv()}>
              {text.exportCsv}
            </button>
          )}
          {hasSource && (
            <p data-hl-part="count" className={classNames?.count}>
              {text.rowCount(total, snapshot.rowCount)}
            </p>
          )}
        </div>
      )}

      {snapshot.status === 'opening' && hasSource && (
        <div data-hl-part="notice" className={classNames?.notice}>
          <ProgressBar label={text.reading(snapshot.progress * 100)} value={snapshot.progress * 100} showValue={false} />
          {view.partial && <p>{text.partial}</p>}
        </div>
      )}
      {leftOut > 0 && snapshot.status === 'ready' && (
        <p data-hl-part="notice" className={classNames?.notice}>
          {text.incomplete(leftOut)}
        </p>
      )}
      {failure && (
        <div role="alert" data-hl-part="notice" data-kind="error" className={classNames?.notice}>
          {text.error} {failure.message}
        </div>
      )}
      {selectable && selectedCount > 0 && (
        <div data-hl-part="selection" className={classNames?.selection}>
          <span>{text.selected(selectedCount)}</span>
          {allOn && !state.selection.all && total > ids.length && (
            <button type="button" data-hl-part="button" onClick={() => state.selectAll()}>
              {text.selectAll(total)}
            </button>
          )}
          <button type="button" data-hl-part="button" onClick={() => void copySelected()}>
            {text.copy}
          </button>
          <button type="button" data-hl-part="button" onClick={() => state.clearSelection()}>
            {text.clearSelection}
          </button>
        </div>
      )}

      <div
        ref={scrollerRef}
        data-hl-part="scroller"
        className={classNames?.scroller}
        onScroll={scroll ? (event) => setScrollTop(event.currentTarget.scrollTop) : undefined}
        tabIndex={scroll && !grid ? 0 : undefined}
        role={scroll && !grid ? 'region' : undefined}
        aria-label={scroll && !grid ? label : undefined}
      >
        <div ref={spacerRef} data-hl-part="spacer" hidden={!scroll ? undefined : false} data-off={scroll ? undefined : ''}>
          <div ref={layerRef} data-hl-part="layer" data-off={scroll ? undefined : ''}>
            <table
              ref={tableRef}
              data-hl-part="table"
              className={classNames?.table}
              role={grid ? 'grid' : undefined}
              aria-label={label}
              aria-rowcount={headerRows + total}
              aria-colcount={shown.length + (selectable ? 1 : 0)}
              aria-busy={view.loading || view.stale || snapshot.status === 'opening' ? true : undefined}
              aria-multiselectable={grid && selectable ? true : undefined}
            >
              <colgroup>
                {selectable && <col data-w="select" />}
                {shown.map((c, i) => (
                  <col key={c.column.key} data-w={i} />
                ))}
              </colgroup>
              <thead ref={headRef} data-hl-part="head" className={classNames?.head}>
                <tr aria-rowindex={1}>
                  {selectable && (
                    <th scope="col" data-hl-part="header-cell" data-kind="select" {...selectPin}>
                      <input ref={headCheck} type="checkbox" data-hl-part="check" aria-label={text.selectPage} checked={allOn} disabled={ids.length === 0} onChange={() => state.setSelected(ids, !allOn)} />
                    </th>
                  )}
                  {shown.map((c) => {
                    const sorted = state.sort.findIndex((s) => s.column === c.column.key);
                    const direction = sorted >= 0 ? state.sort[sorted]!.direction : undefined;
                    const sortable = c.config.sortable !== false;
                    return (
                      <th
                        key={c.column.key}
                        scope="col"
                        data-hl-part="header-cell"
                        className={classNames?.headerCell}
                        data-align={c.align === 'start' ? undefined : c.align}
                        aria-sort={sorted < 0 ? undefined : direction === 'desc' ? 'descending' : 'ascending'}
                        {...pin(c)}
                      >
                        {sortable ? (
                          <button type="button" data-hl-part="sort" className={classNames?.sort} aria-label={undefined} onClick={(event) => state.toggleSort(c.column.key, { additive: event.shiftKey })} title={text.sortBy(c.header)}>
                            <span data-hl-part="header-text">{c.header}</span>
                            <span data-hl-part="sort-mark" aria-hidden="true">
                              {sorted < 0 ? '' : direction === 'desc' ? '▼' : '▲'}
                              {state.sort.length > 1 && sorted >= 0 ? sorted + 1 : ''}
                            </span>
                          </button>
                        ) : (
                          <span data-hl-part="header-text">{c.header}</span>
                        )}
                        <span data-hl-part="resize" aria-hidden="true" onPointerDown={(event) => resizeStart(event, c)} onDoubleClick={() => resetWidth(c)} />
                      </th>
                    );
                  })}
                </tr>
                {showFilters && (
                  <tr aria-rowindex={2} data-hl-part="filter-row">
                    {selectable && <td data-kind="select" {...selectPin} />}
                    {shown.map((c) =>
                      c.config.filterable === false ? (
                        <td key={c.column.key} {...pin(c)} />
                      ) : (
                        <td key={`${c.column.key}:${round}`} {...pin(c)}>
                          <ColumnFilter column={c.column} header={c.header} filter={state.filters.find((f) => f.column === c.column.key)} onChange={(filter) => state.setColumnFilter(c.column.key, filter)} labels={labels} />
                        </td>
                      ),
                    )}
                  </tr>
                )}
              </thead>
              <tbody ref={bodyRef} onKeyDown={grid ? onBodyKeyDown : undefined}>
                {loadingFirst &&
                  Array.from({ length: 6 }, (_, i) => (
                    <tr key={i} data-hl-part="row" data-placeholder="" aria-hidden="true">
                      <td colSpan={shown.length + (selectable ? 1 : 0)} />
                    </tr>
                  ))}
                {items.map(renderRow)}
                {hasSource && view.result && total === 0 && snapshot.status === 'ready' && !failure && (
                  <tr aria-rowindex={headerRows + 1}>
                    <td colSpan={shown.length + (selectable ? 1 : 0)} data-hl-part="empty" className={classNames?.empty}>
                      {emptyState ? (
                        emptyState({ filtered: filtersOn, clearFilters })
                      ) : filtersOn ? (
                        <>
                          {text.noMatches}{' '}
                          <button type="button" data-hl-part="button" onClick={clearFilters}>
                            {text.clearFilters}
                          </button>
                        </>
                      ) : (
                        text.empty
                      )}
                    </td>
                  </tr>
                )}
                {!hasSource && (
                  <tr>
                    <td colSpan={Math.max(1, shown.length)} data-hl-part="empty" className={classNames?.empty}>
                      {text.noFile}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {!scroll && hasSource && total > 0 && (
        <div data-hl-part="footer" className={classNames?.footer}>
          <label data-hl-part="page-size">
            <span>{text.rowsPerPage}</span>
            <select value={state.pageSize} onChange={(event) => state.setPageSize(Number(event.target.value))}>
              {(pageSizes.includes(state.pageSize) ? pageSizes : [...pageSizes, state.pageSize].sort((a, b) => a - b)).map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <Pagination
            page={state.page + 1}
            pageCount={pageCount}
            label={`${label}: pages`}
            onPageChange={(next) => {
              state.setPage(next - 1);
              announce(text.page(next, pageCount));
            }}
          />
        </div>
      )}
      <span id={id} hidden />
    </div>
  );
}

function CellEditor({ edit, label, onChange, onCommit, onCancel }: { edit: Editing; label: string; onChange: (draft: string) => void; onCommit: () => void; onCancel: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <>
      <input
        ref={input}
        data-hl-part="editor"
        type="text"
        autoComplete="off"
        aria-label={label}
        aria-invalid={edit.error ? true : undefined}
        aria-describedby={edit.error ? errorId : undefined}
        aria-busy={edit.saving ? true : undefined}
        readOnly={edit.saving}
        value={edit.draft}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            onCommit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          } else if (event.key === 'Tab') onCommit();
        }}
        onBlur={() => {
          if (!edit.error && !edit.saving) onCommit();
        }}
      />
      {edit.error && (
        <span id={errorId} role="alert" data-hl-part="editor-error">
          {edit.error}
        </span>
      )}
    </>
  );
}
