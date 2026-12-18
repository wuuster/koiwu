/** Every word the table says. Pass `labels` with the ones you change; the rest stay. */
export interface TableLabels {
  search: string;
  filters: string;
  hideFilters: string;
  columns: string;
  undo: string;
  redo: string;
  exportCsv: string;
  noFile: string;
  /** Shown while the file is read, with how far along it is from 0 to 100. */
  reading: (percent: number) => string;
  partial: string;
  incomplete: (left: number) => string;
  empty: string;
  noMatches: string;
  clearFilters: string;
  rowCount: (shown: number, total: number) => string;
  /** The count of the rows chosen. */
  selected: (count: number) => string;
  selectPage: string;
  selectRow: (row: number) => string;
  selectAll: (total: number) => string;
  clearSelection: string;
  copy: string;
  copied: (rows: number) => string;
  sortBy: (header: string) => string;
  sortedBy: (header: string, direction: 'ascending' | 'descending') => string;
  resize: (header: string) => string;
  narrower: string;
  wider: string;
  show: string;
  pin: string;
  rowsPerPage: string;
  page: (page: number, count: number) => string;
  edited: string;
  edit: (header: string) => string;
  cantEdit: string;
  filterOperator: (header: string) => string;
  filterValue: (header: string) => string;
  filterValueTo: (header: string) => string;
  clearFilter: (header: string) => string;
  /** What is said after a pause when the rows shown change: the count and the order. */
  settled: (total: number, rows: number, sort: string) => string;
  error: string;
  loadingRows: string;
}

const n = (value: number) => value.toLocaleString();

export const defaultLabels: TableLabels = {
  search: 'Search',
  filters: 'Filters',
  hideFilters: 'Hide filters',
  columns: 'Columns',
  undo: 'Undo',
  redo: 'Redo',
  exportCsv: 'Export CSV',
  noFile: 'Choose a file to see its rows.',
  reading: (percent) => `Reading the file, ${Math.round(percent)}%`,
  partial: 'Showing the start of the file while the rest is read.',
  incomplete: (left) => `${n(left)} ${left === 1 ? 'record was' : 'records were'} left out because they could not be read.`,
  empty: 'This file has no rows.',
  noMatches: 'No rows match.',
  clearFilters: 'Clear filters',
  rowCount: (shown, total) => (shown === total ? `${n(total)} rows` : `${n(shown)} of ${n(total)} rows`),
  selected: (count) => `${n(count)} ${count === 1 ? 'row' : 'rows'} selected`,
  selectPage: 'Select all rows on this page',
  selectRow: (row) => `Select row ${n(row)}`,
  selectAll: (total) => `Select all ${n(total)} rows`,
  clearSelection: 'Clear selection',
  copy: 'Copy selected rows',
  copied: (rows) => `Copied ${n(rows)} ${rows === 1 ? 'row' : 'rows'}`,
  sortBy: (header) => `Sort by ${header}`,
  sortedBy: (header, direction) => `Sorted by ${header}, ${direction}`,
  resize: (header) => `Resize ${header}`,
  narrower: 'Narrower',
  wider: 'Wider',
  show: 'Show',
  pin: 'Pin',
  rowsPerPage: 'Rows per page',
  page: (page, count) => `Page ${n(page)} of ${n(count)}`,
  edited: 'edited',
  edit: (header) => `Edit ${header}`,
  cantEdit: 'This cell cannot be edited.',
  filterOperator: (header) => `${header}: filter`,
  filterValue: (header) => `${header}: value`,
  filterValueTo: (header) => `${header}: upper value`,
  clearFilter: (header) => `Clear the ${header} filter`,
  settled: (total, rows, sort) => `${sort ? `${sort}. ` : ''}${total === rows ? `${n(total)} rows` : `${n(total)} of ${n(rows)} rows`}`,
  error: 'The table could not be shown.',
  loadingRows: 'Loading rows',
};
